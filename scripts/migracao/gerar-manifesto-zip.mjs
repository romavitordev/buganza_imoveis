/**
 * FASE 5 (alternativa) — monta o manifesto-midia.json quando as fotos
 * vieram de um ZIP baixado do Supabase, e não do baixar-midia.mjs.
 *
 * O subir-midia-s3.mjs só envia o que está no manifesto. Antes de rodar
 * este script, deixe os arquivos assim, dentro da pasta do backup:
 *
 *   backup-marcelo-imoveis/midia/properties/<id-do-imóvel>/<arquivo>
 *
 * (a chave no S3 é o caminho a partir de "properties/", igual ao do
 * Supabase, então as URLs novas só trocam o começo).
 *
 * Uso, na pasta do repositório:
 *   node scripts/migracao/gerar-manifesto-zip.mjs ../backup-marcelo-imoveis
 *
 * Só lê os arquivos e grava o manifesto. Não mexe no S3 nem no banco.
 * Se já existir um manifesto-midia.json, não sobrescreve (use --forcar).
 */
import { createHash } from "node:crypto";
import { access, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const args = process.argv.slice(2);
const forcar = args.includes("--forcar");
const pasta = path.resolve(args.find((a) => !a.startsWith("--")) ?? "../backup-marcelo-imoveis");
const pastaMidia = path.join(pasta, "midia");
const raiz = path.join(pastaMidia, "properties");
const arquivoManifesto = path.join(pasta, "manifesto-midia.json");
const IGNORAR = new Set([".DS_Store", "Thumbs.db", "desktop.ini", ".emptyFolderPlaceholder"]);

async function existe(p) {
  try {
    await access(p);
    return true;
  } catch {
    return false;
  }
}

async function listar(dir) {
  const saida = [];
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const completo = path.join(dir, item.name);
    if (item.isDirectory()) saida.push(...(await listar(completo)));
    else if (item.isFile() && !IGNORAR.has(item.name)) saida.push(completo);
  }
  return saida;
}

async function main() {
  if (!(await existe(raiz))) {
    console.error(`Não achei ${raiz}.`);
    console.error("Extraia o ZIP de modo que fique midia/properties/<id>/<arquivo> dentro da pasta do backup.");
    process.exit(2);
  }
  if ((await existe(arquivoManifesto)) && !forcar) {
    console.error(`Já existe ${arquivoManifesto}. Para gerar de novo, use --forcar.`);
    process.exit(2);
  }

  const caminhos = (await listar(raiz)).sort();
  const arquivos = [];
  let total = 0;
  for (const c of caminhos) {
    const buf = await readFile(c);
    const storageKey = path.relative(pastaMidia, c).split(path.sep).join("/");
    const partes = storageKey.split("/");
    arquivos.push({
      storageKey,
      propertyId: partes.length >= 3 ? partes[1] : null,
      status: "ok",
      bytes: buf.length,
      sha256: createHash("sha256").update(buf).digest("hex"),
      origem: "zip",
    });
    total += buf.length;
  }

  const manifesto = {
    geradoEm: new Date().toISOString(),
    origem: "zip do Supabase (gerar-manifesto-zip.mjs)",
    total: arquivos.length,
    ok: arquivos.length,
    falhas: 0,
    arquivos,
  };
  await writeFile(arquivoManifesto, JSON.stringify(manifesto, null, 2));
  const imoveis = new Set(arquivos.map((a) => a.propertyId).filter(Boolean)).size;
  console.log(`${arquivos.length} arquivos de ${imoveis} imóveis (${(total / 1024 / 1024).toFixed(1)} MB).`);
  console.log(`Manifesto gravado em ${arquivoManifesto}.`);
  console.log("Próximo passo: o ensaio do subir-midia-s3.mjs (sem --aplicar).");
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
