/**
 * DOWNLOAD DE TODAS AS FOTOS E VÍDEOS DO SITE — só leitura.
 *
 * Não apaga nem altera nada no banco nem no Supabase. Baixa cada
 * arquivo que o banco aponta e grava com o MESMO caminho da storageKey
 * (properties/<id>/<arquivo>), que é o que vai para o S3 na Fase 5.
 *
 * Rodar da pasta do repositório, com as variáveis de PRODUÇÃO:
 *   node --env-file=.env.producao.local scripts/migracao/baixar-midia.mjs [pasta-de-saida]
 *
 * Saída (padrão ../backup-marcelo-imoveis, FORA do repositório público):
 *   midia/properties/<id>/<arquivo>   os arquivos
 *   manifesto-midia.json              chave, imóvel, tamanho e SHA-256 de cada um
 *
 * Pode rodar de novo: o que já foi baixado e confere é pulado.
 *
 * Com SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY definidas, também lista o
 * bucket inteiro e baixa arquivos que estão lá mas não no banco
 * (marcados "foraDoBanco": não são usados pelo site, mas guardamos).
 */
import { PrismaClient } from "@prisma/client";
import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const BUCKET = "imoveis";
const PARALELO = 4;
const TENTATIVAS = 3;

const saida = path.resolve(process.argv[2] ?? "../backup-marcelo-imoveis");
const pastaMidia = path.join(saida, "midia");
const prisma = new PrismaClient();

const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const mb = (n) => `${(n / 1024 / 1024).toFixed(1)} MB`;

/** Caminho local seguro para uma storageKey (nunca sai da pasta). */
function caminhoLocal(chave) {
  const destino = path.resolve(pastaMidia, chave);
  if (!destino.startsWith(pastaMidia + path.sep)) {
    throw new Error(`chave suspeita, ignorada: ${chave}`);
  }
  return destino;
}

async function baixar(url) {
  let ultimoErro;
  for (let i = 1; i <= TENTATIVAS; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(120_000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      ultimoErro = e;
      if (i < TENTATIVAS) await new Promise((ok) => setTimeout(ok, 1500 * i));
    }
  }
  throw ultimoErro;
}

/** Lista o bucket inteiro pela API do Storage (precisa da service key). */
async function listarBucket(base, chave) {
  const cab = { apikey: chave, Authorization: `Bearer ${chave}`, "Content-Type": "application/json" };
  const arquivos = [];
  async function listar(prefixo) {
    for (let offset = 0; ; offset += 1000) {
      const r = await fetch(`${base}/storage/v1/object/list/${BUCKET}`, {
        method: "POST",
        headers: cab,
        body: JSON.stringify({ prefix: prefixo, limit: 1000, offset, sortBy: { column: "name", order: "asc" } }),
      });
      if (!r.ok) throw new Error(`listagem do bucket: HTTP ${r.status} ${await r.text().catch(() => "")}`);
      const itens = await r.json();
      for (const item of itens) {
        const nome = prefixo ? `${prefixo}/${item.name}` : item.name;
        if (item.id === null) await listar(nome); // pasta
        else arquivos.push({ chave: nome, bytes: item.metadata?.size ?? null });
      }
      if (itens.length < 1000) break;
    }
  }
  await listar("");
  return arquivos;
}

async function main() {
  const banco = (process.env.DATABASE_URL ?? "").replace(/\/\/[^@]*@/, "//***@");
  console.log(`Banco : ${banco || "(DATABASE_URL vazia)"}`);
  console.log(`Saída : ${saida}\n`);

  const [fotos, imoveis] = await Promise.all([
    prisma.propertyPhoto.findMany({
      select: { url: true, storageKey: true, ordem: true, capa: true, property: { select: { codigo: true } } },
      orderBy: [{ propertyId: "asc" }, { ordem: "asc" }],
    }),
    prisma.property.findMany({
      where: { videoUrl: { not: null } },
      select: { codigo: true, videoUrl: true, videoStorageKey: true },
    }),
  ]);

  const itens = [
    ...fotos.map((f) => ({ tipo: "foto", codigo: f.property.codigo, ordem: f.ordem, capa: f.capa, url: f.url, storageKey: f.storageKey })),
    ...imoveis.map((v) => ({ tipo: "video", codigo: v.codigo, url: v.videoUrl, storageKey: v.videoStorageKey })),
  ];

  // Só o que está no storage remoto. YouTube, seed e fallback local não são arquivos do bucket.
  const remotos = itens.filter((i) => /^https:\/\//.test(i.url ?? "") && (i.storageKey ?? "").startsWith("properties/"));
  const ignorados = itens.length - remotos.length;
  console.log(`${fotos.length} fotos e ${imoveis.length} vídeos no banco; ${remotos.length} arquivos para baixar` +
    (ignorados ? ` (${ignorados} ignorados: YouTube, seed ou upload local)` : "") + ".\n");

  // O Supabase ainda existe? Se o endereço sumiu do DNS, nada vai baixar.
  const hosts = [...new Set(remotos.map((i) => new URL(i.url).host))];
  for (const host of hosts) {
    let existe = await lookup(host).then(() => true, () => false);
    if (!existe) {
      // Atrás de proxy o DNS local pode falhar mesmo com o site no ar: tenta de verdade.
      const exemplo = remotos.find((i) => new URL(i.url).host === host).url;
      existe = await fetch(exemplo, { method: "HEAD", signal: AbortSignal.timeout(15_000) }).then(() => true, () => false);
    }
    if (!existe) {
      console.error(
        `\n❌ O endereço ${host} não existe no DNS.\n` +
          "   O projeto da Supabase está pausado ou foi apagado (item L.1 do INFORMACOES-PENDENTES.md).\n" +
          "   Entre em https://supabase.com/dashboard com a conta dos donos e clique em Restore.\n" +
          "   Depois rode este script de novo. Nada foi baixado.\n"
      );
      process.exitCode = 2;
      return;
    }
  }

  await mkdir(pastaMidia, { recursive: true });
  const arquivoManifesto = path.join(saida, "manifesto-midia.json");
  const anterior = existsSync(arquivoManifesto) ? JSON.parse(await readFile(arquivoManifesto, "utf-8")) : { arquivos: [] };
  const jaBaixados = new Map(anterior.arquivos.filter((a) => a.status === "ok").map((a) => [a.storageKey, a.sha256]));

  // Arquivos que estão no bucket mas não no banco
  const base = (process.env.SUPABASE_URL ?? "").replace(/\/$/, "");
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  let bucket = null;
  if (base && chave) {
    try {
      bucket = await listarBucket(base, chave);
      const doBanco = new Set(remotos.map((i) => i.storageKey));
      const extras = bucket.filter((b) => !doBanco.has(b.chave));
      console.log(`Bucket "${BUCKET}": ${bucket.length} arquivos, ${extras.length} fora do banco.\n`);
      for (const e of extras) {
        remotos.push({ tipo: "foraDoBanco", codigo: null, url: `${base}/storage/v1/object/public/${BUCKET}/${e.chave}`, storageKey: e.chave });
      }
    } catch (e) {
      console.warn(`⚠️  Não consegui listar o bucket (${e.message}). Sigo só com o que o banco aponta.\n`);
    }
  } else {
    console.log("SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY ausentes: baixo só o que o banco aponta.\n");
  }

  const resultado = [];
  let feitos = 0;
  let totalBytes = 0;
  const fila = [...remotos];

  async function trabalhador() {
    for (let item = fila.shift(); item; item = fila.shift()) {
      const registro = { ...item };
      try {
        const destino = caminhoLocal(item.storageKey);
        let buf = null;
        if (existsSync(destino) && jaBaixados.has(item.storageKey)) {
          const atual = await readFile(destino);
          if (sha256(atual) === jaBaixados.get(item.storageKey)) buf = atual;
        }
        const pulado = Boolean(buf);
        if (!buf) {
          buf = await baixar(item.url);
          await mkdir(path.dirname(destino), { recursive: true });
          await writeFile(destino, buf);
        }
        Object.assign(registro, { status: "ok", bytes: buf.length, sha256: sha256(buf), pulado });
        totalBytes += buf.length;
      } catch (e) {
        Object.assign(registro, { status: "falhou", erro: String(e?.message ?? e) });
      }
      resultado.push(registro);
      feitos++;
      const marca = registro.status === "ok" ? (registro.pulado ? "=" : "✓") : "✗";
      console.log(`[${feitos}/${remotos.length}] ${marca} ${item.codigo ?? "-"} ${item.storageKey}${registro.erro ? "  → " + registro.erro : ""}`);
    }
  }
  await Promise.all(Array.from({ length: PARALELO }, trabalhador));

  resultado.sort((a, b) => a.storageKey.localeCompare(b.storageKey));
  const falhas = resultado.filter((r) => r.status !== "ok");
  const manifesto = {
    geradoEm: new Date().toISOString(),
    total: resultado.length,
    ok: resultado.length - falhas.length,
    falhas: falhas.length,
    bytes: totalBytes,
    arquivosNoBucket: bucket ? bucket.length : null,
    arquivos: resultado,
  };
  await writeFile(arquivoManifesto, JSON.stringify(manifesto, null, 2));

  console.log(`\n${manifesto.ok} de ${manifesto.total} arquivos ok (${mb(totalBytes)}).`);
  console.log(`Manifesto: ${arquivoManifesto}`);
  if (falhas.length) {
    console.log(`\n❌ ${falhas.length} falharam. Rode de novo; se continuar, me mande as linhas com ✗.`);
    process.exitCode = 1;
  } else {
    console.log("\n✅ Tudo baixado. Guarde uma segunda cópia (Drive dos donos ou HD externo).");
  }
}

try {
  await main();
} catch (e) {
  console.error("\nFalhou:", e?.message ?? e);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
