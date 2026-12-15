/**
 * INVENTÁRIO DO BANCO — só leitura. Não altera nada.
 *
 * Conta os registros de cada tabela e resume as fotos e vídeos, para
 * comparar depois da migração (Fase 5): os números do banco novo têm
 * que bater com estes.
 *
 * Rodar da pasta do repositório, com as variáveis de PRODUÇÃO:
 *   node --env-file=.env.producao.local scripts/migracao/inventario.mjs [pasta-de-saida]
 *
 * Grava inventario-AAAA-MM-DD.json na pasta de saída (padrão:
 * ../backup-marcelo-imoveis, FORA do repositório, que é público).
 */
import { PrismaClient } from "@prisma/client";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const saida = path.resolve(process.argv[2] ?? "../backup-marcelo-imoveis");
const prisma = new PrismaClient();

function hostDe(url) {
  if (!url) return "(vazio)";
  if (url.startsWith("/")) return "(local) " + url.split("/").slice(0, 3).join("/");
  try { return new URL(url).host; } catch { return "(inválida)"; }
}

function prefixoDe(chave) {
  if (!chave) return "(vazio)";
  if (chave.startsWith("local:")) return "local:";
  if (chave.startsWith("seed/")) return "seed/";
  if (chave.startsWith("properties/")) return "properties/";
  return "(outro)";
}

function agrupar(lista, fn) {
  const r = {};
  for (const x of lista) { const k = fn(x); r[k] = (r[k] ?? 0) + 1; }
  return r;
}

try {
  const banco = (process.env.DATABASE_URL ?? "").replace(/\/\/[^@]*@/, "//***@");
  console.log(`Banco: ${banco || "(DATABASE_URL vazia)"}\n`);

  const [admins, imoveis, fotos, eventos, leads, perguntas, conhecimento] =
    await Promise.all([
      prisma.adminUser.count(),
      prisma.property.findMany({
        select: { codigo: true, status: true, videoUrl: true, videoStorageKey: true, _count: { select: { fotos: true } } },
        orderBy: { codigo: "asc" },
      }),
      prisma.propertyPhoto.findMany({ select: { url: true, storageKey: true } }),
      prisma.propertyEvent.count(),
      prisma.lead.count(),
      prisma.chatPergunta.count(),
      prisma.chatConhecimento.count(),
    ]);

  const videos = imoveis.filter((i) => i.videoUrl);
  const resumo = {
    geradoEm: new Date().toISOString(),
    contagens: {
      AdminUser: admins,
      Property: imoveis.length,
      PropertyPhoto: fotos.length,
      PropertyEvent: eventos,
      Lead: leads,
      ChatPergunta: perguntas,
      ChatConhecimento: conhecimento,
      videos: videos.length,
    },
    imoveisPorStatus: agrupar(imoveis, (i) => i.status),
    fotosPorImovel: Object.fromEntries(imoveis.map((i) => [i.codigo, i._count.fotos])),
    fotosPorHost: agrupar(fotos, (f) => hostDe(f.url)),
    fotosPorTipoDeChave: agrupar(fotos, (f) => prefixoDe(f.storageKey)),
    videosPorHost: agrupar(videos, (v) => hostDe(v.videoUrl)),
  };

  console.table(resumo.contagens);
  console.log("Imóveis por status:", resumo.imoveisPorStatus);
  console.log("Fotos por imóvel:", resumo.fotosPorImovel);
  console.log("Fotos por endereço:", resumo.fotosPorHost);
  console.log("Fotos por tipo de chave:", resumo.fotosPorTipoDeChave);
  console.log("Vídeos por endereço:", resumo.videosPorHost);

  await mkdir(saida, { recursive: true });
  const arquivo = path.join(saida, `inventario-${resumo.geradoEm.slice(0, 10)}.json`);
  await writeFile(arquivo, JSON.stringify(resumo, null, 2));
  console.log(`\nSalvo em ${arquivo}`);
} catch (e) {
  console.error("\nFalhou ao ler o banco:", e?.message ?? e);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
