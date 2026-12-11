/**
 * Textos de busca (title, description) e as PÁGINAS POR INTENÇÃO.
 *
 * Tudo aqui é puro — sem banco, sem Next — para poder ser testado em
 * tests/seo.test.ts e usado igual no servidor e no sitemap.
 */

/** Minúsculas, sem acento, só letras/números separados por espaço. */
function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Slug de URL a partir de um texto livre ("Parque Campolim" → "parque-campolim"). */
export function slugDeTexto(texto: string): string {
  return normalizar(texto).replace(/\s+/g, "-");
}

/**
 * Encurta um texto para caber numa meta description.
 *
 * Corta em PALAVRA inteira e nunca no meio dela: "…220 m² no Condomí…"
 * aparece no Google como texto quebrado e baixa o clique. Sem corte, o
 * texto volta inteiro e sem reticências.
 */
export function resumir(texto: string, max: number): string {
  const limpo = texto.replace(/\s+/g, " ").trim();
  if (limpo.length <= max) return limpo;
  const corte = limpo.slice(0, max - 1);
  const ultimoEspaco = corte.lastIndexOf(" ");
  const base = ultimoEspaco > max * 0.6 ? corte.slice(0, ultimoEspaco) : corte;
  return `${base.replace(/[\s,;:.\-–—]+$/, "")}…`;
}

type TransacaoSeo = "VENDA" | "LOCACAO" | "VENDA_LOCACAO";

/** "à venda", "para alugar", "à venda ou para alugar". */
export function fraseTransacao(transacao: TransacaoSeo): string {
  if (transacao === "VENDA") return "à venda";
  if (transacao === "LOCACAO") return "para alugar";
  return "à venda ou para alugar";
}

interface ImovelSeo {
  titulo: string;
  transacao: TransacaoSeo;
  bairro: string;
  cidade: string;
}

/**
 * Título da aba e do resultado do Google para a página de um imóvel.
 *
 * O título do anúncio descreve a casa ("Casa térrea no Condomínio Ibiti
 * do Paço"), mas a busca de quem procura imóvel tem mais duas palavras:
 * o que quer fazer ("à venda", "para alugar") e onde ("Sorocaba").
 * Elas entram aqui, e o bairro só se o título ainda não disser.
 */
export function tituloSeoImovel(imovel: ImovelSeo): string {
  const titulo = imovel.titulo.trim();
  const tituloNorm = ` ${normalizar(titulo)} `;
  const temBairro = tituloNorm.includes(` ${normalizar(imovel.bairro)} `);
  const temCidade = tituloNorm.includes(` ${normalizar(imovel.cidade)} `);

  const onde = [
    temBairro ? null : imovel.bairro,
    temCidade ? null : imovel.cidade,
  ].filter(Boolean);

  return onde.length > 0
    ? `${titulo} ${fraseTransacao(imovel.transacao)} em ${onde.join(", ")}`
    : `${titulo} ${fraseTransacao(imovel.transacao)}`;
}

/** Meta description de um imóvel: o que, onde, e o começo da descrição. */
export function descricaoSeoImovel(
  imovel: ImovelSeo & { tipoRotulo: string; descricao: string }
): string {
  const abertura = `${imovel.tipoRotulo} ${fraseTransacao(imovel.transacao)} em ${imovel.bairro}, ${imovel.cidade}.`;
  return resumir(`${abertura} ${imovel.descricao}`, 155);
}

/* ------------------------------------------------------------------ */
/* PÁGINAS POR INTENÇÃO                                                 */
/* ------------------------------------------------------------------ */

/**
 * POR QUE ESTAS PÁGINAS EXISTEM.
 *
 * O catálogo /imoveis aceita qualquer combinação de filtro, e por isso
 * TODAS as combinações apontam o canonical para /imoveis — senão o
 * Google indexaria infinitas variações. O efeito colateral é que o site
 * não tinha nenhuma página para "casas à venda em Sorocaba" ou
 * "apartamento para alugar no Campolim", que é como as pessoas buscam.
 *
 * Estas são poucas, de endereço fixo, com título e texto próprios:
 *
 *   /comprar                       /alugar
 *   /comprar/casas                 /alugar/apartamentos
 *   /comprar/bairro/campolim       /alugar/bairro/horto
 *
 * Só existem (200) quando há imóvel ativo que as preencha; sem imóvel,
 * 404. E só pedem indexação quando têm pelo menos MINIMO_PARA_INDEXAR
 * imóveis: uma página de categoria com um imóvel só repete a página do
 * próprio imóvel, e o Google trata isso como conteúdo raso.
 */
export const MINIMO_PARA_INDEXAR = 2;

export type IntencaoTransacao = "comprar" | "alugar";

/** Transações do banco que cada intenção alcança. */
export const TRANSACOES_DA_INTENCAO: Record<IntencaoTransacao, TransacaoSeo[]> = {
  comprar: ["VENDA", "VENDA_LOCACAO"],
  alugar: ["LOCACAO", "VENDA_LOCACAO"],
};

/** "à venda" / "para alugar", para os títulos das páginas por intenção. */
export const FRASE_DA_INTENCAO: Record<IntencaoTransacao, string> = {
  comprar: "à venda",
  alugar: "para alugar",
};

type Subtipo =
  | "CASA"
  | "SOBRADO"
  | "APARTAMENTO"
  | "KITNET"
  | "CHACARA"
  | "SALA_COMERCIAL"
  | "LOJA"
  | "GALPAO"
  | "TERRENO_URBANO"
  | "TERRENO_CONDOMINIO";

/**
 * Categorias de busca. Agrupam subtipos do jeito que as pessoas
 * pesquisam: ninguém busca "terreno urbano", busca "terreno".
 */
export const CATEGORIAS: ReadonlyArray<{
  slug: string;
  /** Plural para títulos: "Casas à venda em Sorocaba". */
  plural: string;
  /** Singular para frases: "1 casa". */
  singular: string;
  subtipos: Subtipo[];
}> = [
  { slug: "casas", plural: "Casas", singular: "casa", subtipos: ["CASA", "SOBRADO"] },
  { slug: "apartamentos", plural: "Apartamentos", singular: "apartamento", subtipos: ["APARTAMENTO", "KITNET"] },
  { slug: "chacaras", plural: "Chácaras", singular: "chácara", subtipos: ["CHACARA"] },
  { slug: "salas-e-lojas", plural: "Salas e lojas", singular: "sala ou loja", subtipos: ["SALA_COMERCIAL", "LOJA"] },
  { slug: "galpoes", plural: "Galpões e barracões", singular: "galpão", subtipos: ["GALPAO"] },
  { slug: "terrenos", plural: "Terrenos", singular: "terreno", subtipos: ["TERRENO_URBANO", "TERRENO_CONDOMINIO"] },
];

export function categoriaPorSlug(slug: string) {
  return CATEGORIAS.find((c) => c.slug === slug) ?? null;
}

export function categoriaDoSubtipo(subtipo: string | null) {
  if (!subtipo) return null;
  return CATEGORIAS.find((c) => (c.subtipos as string[]).includes(subtipo)) ?? null;
}

export function ehIntencao(valor: string): valor is IntencaoTransacao {
  return valor === "comprar" || valor === "alugar";
}

/** Interpretação do caminho depois de /comprar ou /alugar. */
export type RecorteIntencao =
  | { tipo: "todos" }
  | { tipo: "categoria"; slug: string }
  | { tipo: "bairro"; slug: string };

/**
 * [] → todos · ["casas"] → categoria · ["bairro", "campolim"] → bairro.
 * Qualquer outra forma é null (a página responde 404).
 */
export function lerRecorte(segmentos: string[] | undefined): RecorteIntencao | null {
  const s = segmentos ?? [];
  if (s.length === 0) return { tipo: "todos" };
  if (s.length === 1 && categoriaPorSlug(s[0])) return { tipo: "categoria", slug: s[0] };
  if (s.length === 2 && s[0] === "bairro" && /^[a-z0-9-]{2,80}$/.test(s[1])) {
    return { tipo: "bairro", slug: s[1] };
  }
  return null;
}

export function caminhoIntencao(
  intencao: IntencaoTransacao,
  recorte: RecorteIntencao
): string {
  if (recorte.tipo === "todos") return `/${intencao}`;
  if (recorte.tipo === "categoria") return `/${intencao}/${recorte.slug}`;
  return `/${intencao}/bairro/${recorte.slug}`;
}

interface ImovelDaIntencao {
  transacao: TransacaoSeo;
  subtipo: string | null;
  bairro: string;
}

/** O imóvel entra nesta página? Mesma regra no servidor e no sitemap. */
export function imovelCabeNoRecorte(
  imovel: ImovelDaIntencao,
  intencao: IntencaoTransacao,
  recorte: RecorteIntencao
): boolean {
  if (!TRANSACOES_DA_INTENCAO[intencao].includes(imovel.transacao)) return false;
  if (recorte.tipo === "categoria") {
    return categoriaDoSubtipo(imovel.subtipo)?.slug === recorte.slug;
  }
  if (recorte.tipo === "bairro") return slugDeTexto(imovel.bairro) === recorte.slug;
  return true;
}

export interface PaginaDeIntencao {
  caminho: string;
  intencao: IntencaoTransacao;
  recorte: RecorteIntencao;
  total: number;
  /** Nome do bairro com acento, nas páginas de bairro. */
  nomeBairro?: string;
}

/** Texto do link: "Casas à venda", "Para alugar em Campolim". */
export function rotuloDaPagina(pagina: PaginaDeIntencao): string {
  const frase = FRASE_DA_INTENCAO[pagina.intencao];
  if (pagina.recorte.tipo === "categoria") {
    return `${categoriaPorSlug(pagina.recorte.slug)?.plural ?? pagina.recorte.slug} ${frase}`;
  }
  if (pagina.recorte.tipo === "bairro") {
    const texto = `${frase} em ${pagina.nomeBairro ?? pagina.recorte.slug}`;
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }
  return `Todos os imóveis ${frase}`;
}

/**
 * Todas as páginas por intenção que os imóveis ativos preenchem, com a
 * contagem de cada uma. Usada no sitemap e nos links "buscas frequentes".
 */
export function paginasDeIntencao(
  imoveis: ImovelDaIntencao[]
): PaginaDeIntencao[] {
  const contagem = new Map<string, Omit<PaginaDeIntencao, "caminho">>();

  const somar = (
    intencao: IntencaoTransacao,
    recorte: RecorteIntencao,
    nomeBairro?: string
  ) => {
    const caminho = caminhoIntencao(intencao, recorte);
    const atual = contagem.get(caminho);
    if (atual) atual.total += 1;
    else contagem.set(caminho, { intencao, recorte, total: 1, nomeBairro });
  };

  for (const imovel of imoveis) {
    for (const intencao of ["comprar", "alugar"] as const) {
      if (!TRANSACOES_DA_INTENCAO[intencao].includes(imovel.transacao)) continue;
      somar(intencao, { tipo: "todos" });
      const categoria = categoriaDoSubtipo(imovel.subtipo);
      if (categoria) somar(intencao, { tipo: "categoria", slug: categoria.slug });
      somar(intencao, { tipo: "bairro", slug: slugDeTexto(imovel.bairro) }, imovel.bairro);
    }
  }

  return Array.from(contagem.entries())
    .map(([caminho, v]) => ({ caminho, ...v }))
    .sort((a, b) => b.total - a.total || a.caminho.localeCompare(b.caminho));
}
