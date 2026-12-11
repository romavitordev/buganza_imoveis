import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";
import { siteUrl } from "@/lib/site-url";
import { MINIMO_PARA_INDEXAR, paginasDeIntencao } from "@/lib/seo";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();

  const fixas: MetadataRoute.Sitemap = [
    { url: base, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/imoveis`, changeFrequency: "daily", priority: 0.9 },
    { url: `${base}/anunciar`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/privacidade`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/termos`, changeFrequency: "yearly", priority: 0.2 },
  ];

  const imoveis = await prisma.property
    .findMany({
      where: { status: "ATIVO" },
      select: {
        slug: true,
        atualizadoEm: true,
        transacao: true,
        subtipo: true,
        bairro: true,
        fotos: { orderBy: { ordem: "asc" }, select: { url: true }, take: 10 },
      },
    })
    .catch((erro: unknown) => {
      // Antes era um catch mudo: banco fora do ar e o sitemap saía só com
      // as 3 páginas fixas, sem ninguém saber. Continua não derrubando o
      // sitemap, mas deixa rastro no log da Vercel.
      console.error("[sitemap] falha ao ler os imóveis do banco:", erro);
      return [];
    });

  // Páginas por intenção (/comprar/casas…): só as indexáveis entram
  const intencoes = paginasDeIntencao(imoveis)
    .filter((p) => p.total >= MINIMO_PARA_INDEXAR)
    .map((p) => ({
      url: `${base}${p.caminho}`,
      changeFrequency: "weekly" as const,
      priority: p.recorte.tipo === "todos" ? 0.8 : 0.7,
    }));

  return [
    ...fixas,
    ...intencoes,
    ...imoveis.map((imovel) => ({
      url: `${base}/imoveis/${imovel.slug}`,
      lastModified: imovel.atualizadoEm,
      changeFrequency: "weekly" as const,
      priority: 0.8,
      // Fotos no sitemap: é por elas que o imóvel aparece na busca de imagens
      images: imovel.fotos.map((f) => f.url),
    })),
  ];
}
