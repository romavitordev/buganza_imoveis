import { randomUUID } from "crypto";
import path from "path";
import { mkdir, writeFile, unlink } from "fs/promises";
import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/**
 * Storage de fotos e vídeos dos imóveis. Três backends, nesta ordem:
 *
 *  1. AWS S3 (destino da migração para a AWS) — quando S3_BUCKET,
 *     S3_REGION e S3_PUBLIC_URL existem. Upload direto do navegador por
 *     URL pré-assinada; leitura pública pelo S3_PUBLIC_URL (o próprio
 *     bucket ou um CloudFront na frente).
 *  2. Supabase Storage (produção atual), bucket público "imoveis", com a
 *     SERVICE_ROLE_KEY (nunca exposta ao cliente).
 *  3. Desenvolvimento sem nenhum dos dois: fallback para public/uploads,
 *     com aviso no console. Bloqueado em produção.
 *
 * As chaves são as MESMAS nos dois serviços (properties/<id>/<arquivo>):
 * migrar é copiar os arquivos com o mesmo caminho e trocar o começo da
 * URL no banco (scripts/migracao/).
 *
 * ATENÇÃO: só defina S3_* em produção DEPOIS de copiar os arquivos para
 * o bucket. A exclusão segue o backend ativo; com S3 ligado e os
 * arquivos ainda no Supabase, excluir uma foto não apagaria o original.
 */

const BUCKET = "imoveis";
const LOCAL_PREFIX = "local:";

/* ------------------------------- S3 --------------------------------- */

interface S3Config {
  bucket: string;
  region: string;
  publicUrl: string;
  endpoint?: string;
}

function s3Config(): S3Config | null {
  const bucket = process.env.S3_BUCKET;
  const region = process.env.S3_REGION;
  const publicUrl = process.env.S3_PUBLIC_URL;
  if (!bucket || !region || !publicUrl) return null;
  return {
    bucket,
    region,
    publicUrl: publicUrl.replace(/\/$/, ""),
    endpoint: process.env.S3_ENDPOINT || undefined,
  };
}

let clienteS3: { chave: string; cliente: S3Client } | null = null;

function s3(config: S3Config): S3Client {
  const chave = `${config.region}|${config.endpoint ?? ""}`;
  if (!clienteS3 || clienteS3.chave !== chave) {
    clienteS3 = {
      chave,
      cliente: new S3Client({
        region: config.region,
        // S3_ENDPOINT só para S3 compatível (MinIO em teste local)
        ...(config.endpoint
          ? { endpoint: config.endpoint, forcePathStyle: true }
          : {}),
        // Credenciais: AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY (cadeia
        // padrão do SDK). Use um usuário IAM restrito a este bucket.
        //
        // Sem isto o SDK põe checksum CRC32 na URL pré-assinada, calculado
        // sobre um corpo vazio — e o PUT do navegador com o arquivo de
        // verdade é recusado pelo S3.
        requestChecksumCalculation: "WHEN_REQUIRED",
        responseChecksumValidation: "WHEN_REQUIRED",
      }),
    };
  }
  return clienteS3.cliente;
}

/** Origem (https://host) para onde o navegador envia o PUT pré-assinado. */
export function origemUploadS3(): string | null {
  const config = s3Config();
  if (!config) return null;
  if (config.endpoint) return new URL(config.endpoint).origin;
  return `https://${config.bucket}.s3.${config.region}.amazonaws.com`;
}

/** Qual backend está ativo (para health check e logs). */
export function backendDeStorage(): "s3" | "supabase" | "local" {
  if (s3Config()) return "s3";
  if (supabaseConfig()) return "supabase";
  return "local";
}

/* ----------------------------- Supabase ----------------------------- */

function supabaseConfig(): { url: string; serviceKey: string } | null {
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return { url: url.replace(/\/$/, ""), serviceKey };
}

/**
 * Cabeçalhos de autenticação do Supabase Storage.
 *
 * DOIS cabeçalhos, e não um, porque o Supabase tem duas gerações de
 * chave em circulação:
 *
 *  - as LEGADAS (`service_role`) são JWT e são aceitas em
 *    `Authorization: Bearer`;
 *  - as NOVAS (`sb_secret_…`) NÃO são JWT. Mandadas como Bearer, o
 *    Storage recusa com "Invalid Compact JWS" — ele tenta decodificar um
 *    token que não existe. Elas são aceitas no cabeçalho `apikey`.
 *
 * Mandar os dois faz as duas gerações funcionarem, e é o que a própria
 * biblioteca oficial do Supabase faz. Descoberto testando o bucket real:
 * com só o Bearer, TODO upload de foto falharia em produção — e só no
 * dia em que alguém tentasse enviar a primeira.
 */
function cabecalhosAuth(serviceKey: string): Record<string, string> {
  return { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
}

let avisoFallbackDado = false;

function avisarFallbackLocal() {
  if (avisoFallbackDado) return;
  avisoFallbackDado = true;
  console.warn(
    "\n⚠️  [storage] Nem S3_* nem SUPABASE_* definidas." +
      "\n   Usando fallback local em public/uploads (só desenvolvimento)." +
      "\n   Configure o S3 (ou o Supabase) antes do deploy.\n"
  );
}

export interface UploadResult {
  url: string;
  storageKey: string;
}

/** Nome + MIME — o suficiente para escolher a extensão sem ter o arquivo. */
interface ArquivoInfo {
  name: string;
  type: string;
}

/** Chave de storage para uma nova foto do imóvel. */
export function chaveNovaFoto(
  propertyId: string,
  arquivo: ArquivoInfo
): string {
  return `properties/${propertyId}/${randomUUID()}.${extensaoSegura(arquivo)}`;
}

/** Chave de storage para o vídeo do imóvel. */
export function chaveNovoVideo(
  propertyId: string,
  arquivo: ArquivoInfo
): string {
  return `properties/${propertyId}/video-${randomUUID()}.${extensaoVideoSegura(
    arquivo
  )}`;
}

/** URL pública de uma chave no storage ativo (S3 ou Supabase). */
export function urlPublicaDaChave(storageKey: string): string {
  const s3c = s3Config();
  if (s3c) return `${s3c.publicUrl}/${storageKey}`;
  const config = supabaseConfig();
  if (!config) {
    throw new Error(
      "Storage não configurado: defina S3_BUCKET/S3_REGION/S3_PUBLIC_URL (ou SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY)."
    );
  }
  return `${config.url}/storage/v1/object/public/${BUCKET}/${storageKey}`;
}

export interface SignedUpload {
  /** URL para o navegador fazer PUT do arquivo diretamente. */
  uploadUrl: string;
  storageKey: string;
  publicUrl: string;
}

/** Validade da URL pré-assinada do S3. */
const VALIDADE_UPLOAD_S = 10 * 60;

/**
 * Cria uma URL assinada de upload direto (navegador → S3 ou Supabase): o
 * arquivo não passa pelo servidor do site. Retorna null quando nenhum
 * storage remoto está configurado (dev usa o fallback multipart local).
 *
 * No S3, o tipo e o tamanho entram na assinatura: o navegador só
 * consegue enviar exatamente o arquivo que a rota validou.
 */
export async function criarUploadAssinado(
  storageKey: string,
  arquivo?: { contentType?: string; tamanho?: number }
): Promise<SignedUpload | null> {
  const s3c = s3Config();
  if (s3c) {
    const uploadUrl = await getSignedUrl(
      s3(s3c),
      new PutObjectCommand({
        Bucket: s3c.bucket,
        Key: storageKey,
        ContentType: arquivo?.contentType,
        ContentLength: arquivo?.tamanho,
      }),
      {
        expiresIn: VALIDADE_UPLOAD_S,
        // Sem isto o SDK deixa o Content-Type fora da assinatura (o
        // Content-Length já entra por padrão)
        signableHeaders: new Set(["content-type"]),
      }
    );
    return {
      uploadUrl,
      storageKey,
      publicUrl: `${s3c.publicUrl}/${storageKey}`,
    };
  }

  const config = supabaseConfig();
  if (!config) return null;

  const response = await fetch(
    `${config.url}/storage/v1/object/upload/sign/${BUCKET}/${storageKey}`,
    {
      method: "POST",
      headers: {
        ...cabecalhosAuth(config.serviceKey),
        "Content-Type": "application/json",
      },
      body: "{}",
    }
  );

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(
      `Falha ao assinar o upload (${response.status}): ${body}`
    );
  }

  const data = (await response.json()) as { url?: string };
  if (!data.url) {
    throw new Error("Resposta inesperada do Supabase ao assinar o upload.");
  }

  return {
    uploadUrl: `${config.url}/storage/v1${data.url}`,
    storageKey,
    publicUrl: `${config.url}/storage/v1/object/public/${BUCKET}/${storageKey}`,
  };
}

/** Faz upload de uma foto e retorna URL pública + chave de storage. */
export async function uploadPropertyPhoto(
  propertyId: string,
  file: File
): Promise<UploadResult> {
  return uploadArquivo(chaveNovaFoto(propertyId, file), file, propertyId);
}

/** Faz upload do vídeo do imóvel (exibido só no detalhe, nunca como capa). */
export async function uploadPropertyVideo(
  propertyId: string,
  file: File
): Promise<UploadResult> {
  return uploadArquivo(chaveNovoVideo(propertyId, file), file, propertyId);
}

async function uploadArquivo(
  key: string,
  file: File,
  propertyId: string
): Promise<UploadResult> {
  const buffer = Buffer.from(await file.arrayBuffer());

  const s3c = s3Config();
  if (s3c) {
    await s3(s3c).send(
      new PutObjectCommand({
        Bucket: s3c.bucket,
        Key: key,
        Body: buffer,
        ContentType: file.type || "application/octet-stream",
        // Chave tem UUID: o arquivo nunca muda, pode ficar em cache
        CacheControl: "public, max-age=31536000, immutable",
      })
    );
    return { url: `${s3c.publicUrl}/${key}`, storageKey: key };
  }

  const config = supabaseConfig();

  if (!config) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "Storage não configurado: defina S3_BUCKET/S3_REGION/S3_PUBLIC_URL (ou SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY)."
      );
    }
    avisarFallbackLocal();
    const localDir = path.join(
      process.cwd(),
      "public",
      "uploads",
      "properties",
      propertyId
    );
    await mkdir(localDir, { recursive: true });
    const fileName = path.basename(key);
    await writeFile(path.join(localDir, fileName), buffer);
    return {
      url: `/uploads/properties/${propertyId}/${fileName}`,
      storageKey: `${LOCAL_PREFIX}${key}`,
    };
  }
  return uploadSupabase(config, key, file, buffer);
}

async function uploadSupabase(
  config: { url: string; serviceKey: string },
  key: string,
  file: File,
  buffer: Buffer
): Promise<UploadResult> {

  const response = await fetch(
    `${config.url}/storage/v1/object/${BUCKET}/${key}`,
    {
      method: "POST",
      headers: {
        ...cabecalhosAuth(config.serviceKey),
        "Content-Type": file.type || "application/octet-stream",
        "x-upsert": "false",
      },
      body: new Uint8Array(buffer),
    }
  );

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(
      `Falha no upload para o Supabase (${response.status}): ${body}`
    );
  }

  return {
    url: `${config.url}/storage/v1/object/public/${BUCKET}/${key}`,
    storageKey: key,
  };
}

/** Remove uma foto do storage (S3, Supabase ou fallback local). Não lança em caso de arquivo já ausente. */
export async function deletePropertyPhoto(storageKey: string): Promise<void> {
  // Fotos do seed não têm arquivo real no storage
  if (storageKey.startsWith("seed/")) return;

  if (storageKey.startsWith(LOCAL_PREFIX)) {
    const relative = storageKey.slice(LOCAL_PREFIX.length);
    const filePath = path.join(process.cwd(), "public", "uploads", relative);
    try {
      await unlink(filePath);
    } catch {
      // arquivo já não existe — ok
    }
    return;
  }

  const s3c = s3Config();
  if (s3c) {
    try {
      // S3 responde 204 mesmo se a chave já não existir
      await s3(s3c).send(
        new DeleteObjectCommand({ Bucket: s3c.bucket, Key: storageKey })
      );
    } catch (e) {
      console.error(`[storage] Falha ao excluir ${storageKey} do S3:`, e);
    }
    return;
  }

  const config = supabaseConfig();
  if (!config) {
    avisarFallbackLocal();
    return;
  }

  const response = await fetch(
    `${config.url}/storage/v1/object/${BUCKET}/${storageKey}`,
    {
      method: "DELETE",
      headers: { ...cabecalhosAuth(config.serviceKey) },
    }
  );

  // 404 = já foi removido; qualquer outro erro é registrado mas não interrompe o fluxo
  if (!response.ok && response.status !== 404) {
    console.error(
      `[storage] Falha ao excluir ${storageKey}: ${response.status}`
    );
  }
}

/** Remove várias fotos do storage, tolerando falhas individuais. */
export async function deletePropertyPhotos(
  storageKeys: string[]
): Promise<void> {
  await Promise.allSettled(storageKeys.map(deletePropertyPhoto));
}

/** Remove o vídeo do imóvel do storage (mesma mecânica das fotos). */
export const deletePropertyVideo = deletePropertyPhoto;

const EXTENSOES_VALIDAS = new Set(["jpg", "jpeg", "png", "webp", "avif", "gif"]);

function extensaoSegura(file: ArquivoInfo): string {
  const daMime = file.type.split("/")[1]?.toLowerCase() ?? "";
  if (EXTENSOES_VALIDAS.has(daMime)) return daMime === "jpeg" ? "jpg" : daMime;
  const doNome = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (EXTENSOES_VALIDAS.has(doNome)) return doNome === "jpeg" ? "jpg" : doNome;
  return "jpg";
}

const EXTENSOES_VIDEO = new Set(["mp4", "webm", "mov", "m4v"]);

function extensaoVideoSegura(file: ArquivoInfo): string {
  const daMime = file.type.split("/")[1]?.toLowerCase() ?? "";
  if (daMime === "quicktime") return "mov";
  if (EXTENSOES_VIDEO.has(daMime)) return daMime;
  const doNome = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (EXTENSOES_VIDEO.has(doNome)) return doNome;
  return "mp4";
}
