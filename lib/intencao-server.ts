import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { toPublicPropertyDTOList, type PublicPropertyDTO } from "@/lib/dto";
import {
  categoriaPorSlug,
  FRASE_DA_INTENCAO,
  imovelCabeNoRecorte,
  MINIMO_PARA_INDEXAR,
  paginasDeIntencao,
  slugDeTexto,
  type IntencaoTransacao,
  type RecorteIntencao,
} from "@/lib/seo";
import { MARCA } from "@/lib/marca";

/**
 * Consultas das páginas por intenção (/comprar, /alugar).
 * A regra de quem entra em cada página vive em lib/seo.ts, pura e
 * testada; aqui só se busca no banco e aplica.
 */

/** Todos os ativos, uma vez por renderização (metadata + página dividem). */
export const imoveisAtivos = cache(async (): Promise<PublicPropertyDTO[]> => {
  return prisma.property
    .findMany({
      where: { status: "ATIVO" },
      include: { fotos: { orderBy: { ordem: "asc" } } },
      orderBy: { atualizadoEm: "desc" },
    })
    .then(toPublicPropertyDTOList);
});

export interface DadosIntencao {
  imoveis: PublicPropertyDTO[];
  titulo: string;
  descricao: string;
  /** Nome do recorte para o breadcrumb ("Casas", "Campolim"…). */
  rotulo: string;
  indexavel: boolean;
}

export async function dadosDaIntencao(
  intencao: IntencaoTransacao,
  recorte: RecorteIntencao
): Promise<DadosIntencao | null> {
  const todos = await imoveisAtivos();
  const imoveis = todos.filter((i) => imovelCabeNoRecorte(i, intencao, recorte));
  if (imoveis.length === 0) return null;

  const frase = FRASE_DA_INTENCAO[intencao];
  const cidade = MARCA.cidade;
  let titulo: string;
  let rotulo: string;

  if (recorte.tipo === "categoria") {
    const categoria = categoriaPorSlug(recorte.slug)!;
    titulo = `${categoria.plural} ${frase} em ${cidade}`;
    rotulo = categoria.plural;
  } else if (recorte.tipo === "bairro") {
    // O nome como está cadastrado, com acento ("Ibiti do Paço")
    const bairro =
      imoveis.find((i) => slugDeTexto(i.bairro) === recorte.slug)?.bairro ??
      recorte.slug;
    titulo = `Imóveis ${frase} em ${bairro}, ${cidade}`;
    rotulo = bairro;
  } else {
    titulo = `Imóveis ${frase} em ${cidade} e região`;
    rotulo = intencao === "comprar" ? "Comprar" : "Alugar";
  }

  const quantidade =
    imoveis.length === 1 ? "1 imóvel disponível" : `${imoveis.length} imóveis disponíveis`;
  const bairros = Array.from(new Set(imoveis.map((i) => i.bairro))).slice(0, 4);
  const descricao =
    `${titulo}: ${quantidade}` +
    (recorte.tipo === "bairro" ? "" : ` em ${bairros.join(", ")}`) +
    `. Fotos, ficha completa e atendimento pelo WhatsApp com a ${MARCA.nomeCurto}, CRECI ${MARCA.creci}.`;

  return {
    imoveis,
    titulo,
    descricao,
    rotulo,
    indexavel: imoveis.length >= MINIMO_PARA_INDEXAR,
  };
}

/** Páginas por intenção existentes hoje, para sitemap e links internos. */
export async function paginasDeIntencaoAtivas() {
  const todos = await imoveisAtivos();
  return paginasDeIntencao(todos);
}
