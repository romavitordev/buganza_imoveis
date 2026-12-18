/**
 * FASE 5 — envia para o S3 as fotos e vídeos do backup (baixar-midia.mjs).
 *
 * Lê o manifesto-midia.json e sobe cada arquivo com a MESMA chave
 * (properties/<id>/<arquivo>), então as URLs novas só trocam o começo.
 * Não mexe no banco: isso é o reescrever-urls.mjs, depois.
 *
 * Por padrão só mostra o que faria (ensaio). Para enviar de verdade:
 *   node --env-file=.env.aws.local scripts/migracao/subir-midia-s3.mjs [pasta-do-backup] --aplicar
 *
 * Variáveis: S3_BUCKET, S3_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY
 * (e S3_ENDPOINT opcional, para testar com MinIO).
 *
 * Pode rodar de novo: o que já está no S3 com o mesmo tamanho é pulado.
 */
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

const args = process.argv.slice(2);
const aplicar = args.includes("--aplicar");
const pasta = path.resolve(args.find((a) => !a.startsWith("--")) ?? "../backup-marcelo-imoveis");
const pastaMidia = path.join(pasta, "midia");
const PARALELO = 4;

const TIPOS = {
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp",
  ".avif": "image/avif", ".gif": "image/gif", ".mp4": "video/mp4", ".webm": "video/webm",
  ".mov": "video/quicktime",
};

const bucket = process.env.S3_BUCKET;
const regiao = process.env.S3_REGION;
if (!bucket || !regiao) {
  console.error("Defina S3_BUCKET e S3_REGION (e as credenciais AWS).");
  process.exit(2);
}
const s3 = new S3Client({
  region: regiao,
  ...(process.env.S3_ENDPOINT ? { endpoint: process.env.S3_ENDPOINT, forcePathStyle: true } : {}),
});

function caminhoLocal(chave) {
  const destino = path.resolve(pastaMidia, chave);
  if (!destino.startsWith(pastaMidia + path.sep)) throw new Error(`chave suspeita: ${chave}`);
  return destino;
}

async function tamanhoNoS3(chave) {
  try {
    const r = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: chave }));
    return r.ContentLength ?? null;
  } catch (e) {
    if (e?.$metadata?.httpStatusCode === 404 || e?.name === "NotFound") return null;
    throw e;
  }
}

async function main() {
  const manifesto = JSON.parse(await readFile(path.join(pasta, "manifesto-midia.json"), "utf-8"));
  const arquivos = manifesto.arquivos.filter((a) => a.status === "ok" && a.storageKey.startsWith("properties/"));
  console.log(`${aplicar ? "ENVIANDO" : "ENSAIO (nada é enviado; use --aplicar)"} → s3://${bucket}`);
  console.log(`${arquivos.length} arquivos no manifesto; ${manifesto.falhas} falharam no download e ficam de fora.\n`);

  const fila = [...arquivos];
  const cont = { enviados: 0, pulados: 0, falhas: 0, bytes: 0 };
  let n = 0;

  async function trabalhador() {
    for (let a = fila.shift(); a; a = fila.shift()) {
      let marca = "";
      let erro = "";
      try {
        const buf = await readFile(caminhoLocal(a.storageKey));
        const hash = createHash("sha256").update(buf).digest("hex");
        if (hash !== a.sha256) throw new Error("arquivo local não confere com o manifesto");
        const noS3 = await tamanhoNoS3(a.storageKey);
        if (noS3 === buf.length) {
          marca = "=";
          cont.pulados++;
        } else if (!aplicar) {
          marca = "→";
          cont.enviados++;
          cont.bytes += buf.length;
        } else {
          const ext = path.extname(a.storageKey).toLowerCase();
          await s3.send(new PutObjectCommand({
            Bucket: bucket,
            Key: a.storageKey,
            Body: buf,
            ContentType: TIPOS[ext] ?? "application/octet-stream",
            CacheControl: "public, max-age=31536000, immutable",
          }));
          marca = "✓";
          cont.enviados++;
          cont.bytes += buf.length;
        }
      } catch (e) {
        marca = "✗";
        erro = `  → ${e?.message ?? e}`;
        cont.falhas++;
      }
      console.log(`[${++n}/${arquivos.length}] ${marca} ${a.storageKey}${erro}`);
    }
  }
  await Promise.all(Array.from({ length: PARALELO }, trabalhador));

  const mb = (cont.bytes / 1024 / 1024).toFixed(1);
  console.log(`\n${aplicar ? "Enviados" : "Seriam enviados"}: ${cont.enviados} (${mb} MB) · já no S3: ${cont.pulados} · falhas: ${cont.falhas}`);
  if (cont.falhas) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
