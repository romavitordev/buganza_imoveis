/**
 * FASE 5 — aponta as fotos e vídeos do banco para o S3.
 *
 * Troca PropertyPhoto.url e Property.videoUrl de cada arquivo com chave
 * properties/... para S3_PUBLIC_URL + "/" + chave, MAS só quando o
 * arquivo já está no S3 (confere um por um). YouTube, seed e upload local
 * ficam como estão.
 *
 * Por padrão só mostra o que faria (ensaio). Para gravar:
 *   node --env-file=.env.aws.local scripts/migracao/reescrever-urls.mjs [pasta-de-saida] --aplicar
 *
 * Antes de gravar, salva desfazer-urls-<data>.json com as URLs antigas na
 * pasta de saída (padrão ../backup-marcelo-imoveis). Para voltar atrás:
 *   node ... scripts/migracao/reescrever-urls.mjs --desfazer <arquivo.json>
 *
 * Depois de gravar, as páginas em cache (ISR) ainda mostram as URLs
 * antigas por até 1 hora; um deploy novo ou o "Publicar" do painel limpa.
 */
import { HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { PrismaClient } from "@prisma/client";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const args = process.argv.slice(2);
const aplicar = args.includes("--aplicar");
const iDesfazer = args.indexOf("--desfazer");
const arquivoDesfazer = iDesfazer >= 0 ? args[iDesfazer + 1] : null;
const saida = path.resolve(args.find((a, i) => !a.startsWith("--") && (iDesfazer < 0 || i !== iDesfazer + 1)) ?? "../backup-marcelo-imoveis");

const prisma = new PrismaClient();

async function desfazer(arquivo) {
  const dados = JSON.parse(await readFile(arquivo, "utf-8"));
  await prisma.$transaction([
    ...dados.fotos.map((f) => prisma.propertyPhoto.update({ where: { id: f.id }, data: { url: f.urlAntiga } })),
    ...dados.videos.map((v) => prisma.property.update({ where: { id: v.id }, data: { videoUrl: v.urlAntiga } })),
  ]);
  console.log(`Desfeito: ${dados.fotos.length} fotos e ${dados.videos.length} vídeos voltaram às URLs antigas.`);
}

async function main() {
  if (arquivoDesfazer) return desfazer(arquivoDesfazer);

  const bucket = process.env.S3_BUCKET;
  const publica = (process.env.S3_PUBLIC_URL ?? "").replace(/\/+$/, "");
  if (!bucket || !process.env.S3_REGION || !/^https:\/\//.test(publica)) {
    console.error("Defina S3_BUCKET, S3_REGION e S3_PUBLIC_URL (https://...).");
    process.exitCode = 2;
    return;
  }
  const s3 = new S3Client({
    region: process.env.S3_REGION,
    ...(process.env.S3_ENDPOINT ? { endpoint: process.env.S3_ENDPOINT, forcePathStyle: true } : {}),
  });
  const existe = async (chave) =>
    s3.send(new HeadObjectCommand({ Bucket: bucket, Key: chave })).then(() => true, (e) => {
      if (e?.$metadata?.httpStatusCode === 404 || e?.name === "NotFound") return false;
      throw e;
    });

  const [fotos, imoveis] = await Promise.all([
    prisma.propertyPhoto.findMany({ select: { id: true, url: true, storageKey: true } }),
    prisma.property.findMany({
      where: { videoUrl: { not: null } },
      select: { id: true, codigo: true, videoUrl: true, videoStorageKey: true },
    }),
  ]);

  const candidatos = [
    ...fotos.map((f) => ({ tipo: "foto", id: f.id, url: f.url, chave: f.storageKey })),
    ...imoveis.map((p) => ({ tipo: "video", id: p.id, url: p.videoUrl, chave: p.videoStorageKey })),
  ].filter((c) => (c.chave ?? "").startsWith("properties/") && /^https:\/\//.test(c.url ?? ""));

  const trocar = [];
  const faltando = [];
  let jaNoS3 = 0;
  for (const c of candidatos) {
    const nova = `${publica}/${c.chave}`;
    if (c.url === nova) { jaNoS3++; continue; }
    if (await existe(c.chave)) trocar.push({ ...c, nova });
    else faltando.push(c);
  }

  console.log(`${aplicar ? "GRAVANDO" : "ENSAIO (nada muda no banco; use --aplicar)"}`);
  console.log(`${candidatos.length} arquivos do storage no banco: ${trocar.length} para trocar, ${jaNoS3} já no S3, ${faltando.length} ainda não estão no S3.`);
  for (const f of faltando.slice(0, 20)) console.log(`  ✗ falta no S3: ${f.chave}`);
  if (faltando.length > 20) console.log(`  … e mais ${faltando.length - 20}`);
  for (const t of trocar.slice(0, 5)) console.log(`  ${t.url}\n    → ${t.nova}`);

  if (!aplicar || trocar.length === 0) return;

  const arquivo = path.join(saida, `desfazer-urls-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  await writeFile(arquivo, JSON.stringify({
    geradoEm: new Date().toISOString(),
    fotos: trocar.filter((t) => t.tipo === "foto").map((t) => ({ id: t.id, urlAntiga: t.url })),
    videos: trocar.filter((t) => t.tipo === "video").map((t) => ({ id: t.id, urlAntiga: t.url })),
  }, null, 2));
  console.log(`\nURLs antigas salvas em ${arquivo}`);

  await prisma.$transaction(trocar.map((t) => t.tipo === "foto"
    ? prisma.propertyPhoto.update({ where: { id: t.id }, data: { url: t.nova } })
    : prisma.property.update({ where: { id: t.id }, data: { videoUrl: t.nova } })));
  console.log(`✅ ${trocar.length} URLs trocadas.`);
  if (faltando.length) process.exitCode = 1;
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
