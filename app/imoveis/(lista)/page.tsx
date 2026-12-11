import type { Metadata } from "next";
import Link from "next/link";
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  SearchX,
} from "lucide-react";
import { Prisma, TipoImovel, Transacao } from "@prisma/client";
import PropertyCard from "@/components/PropertyCard";
import CatalogoFiltros, {
  type FiltrosCatalogo,
} from "@/components/CatalogoFiltros";
import SiteNav from "@/components/SiteNav";
import SiteFooter from "@/components/SiteFooter";
import { prisma } from "@/lib/prisma";
import { toPublicPropertyDTOList } from "@/lib/dto";
import { linkWhatsAppGeral } from "@/lib/whatsapp";
import { normalizarPreco } from "@/lib/preco";
import { MARCA } from "@/lib/marca";
import { MINIMO_PARA_INDEXAR, paginasDeIntencao, rotuloDaPagina } from "@/lib/seo";
import FormLead from "@/components/FormLead";

// A página lê searchParams (filtros/busca/ordenação) — renderização dinâmica
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Imóveis disponíveis",
  description:
    `Catálogo de imóveis residenciais e comerciais da ${MARCA.nome}. Compra, venda e locação em ${MARCA.regiao}.`,
  // Combinações de filtros geram URLs infinitas — o Google indexa só /imoveis
  alternates: { canonical: "/imoveis" },
};

const POR_PAGINA = 12;

interface SearchParams {
  tipo?: string;
  transacao?: string;
  cidade?: string;
  bairro?: string;
  quartos?: string;
  precoMin?: string;
  precoMax?: string;
  q?: string;
  ordem?: string;
  pagina?: string;
}

type Ordem = "recentes" | "preco-asc" | "preco-desc";

function inteiroPositivo(valor: string | undefined, max: number): number | undefined {
  const n = Number(valor);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : undefined;
}

function precoDaUrl(valor: string | undefined): number | undefined {
  const n = normalizarPreco(valor ?? "");
  return n !== null && !Number.isNaN(n) && n > 0 ? n : undefined;
}

function urlDaPagina(filtros: FiltrosCatalogo, pagina: number): string {
  const query = new URLSearchParams();
  if (filtros.q) query.set("q", filtros.q);
  if (filtros.tipo) query.set("tipo", filtros.tipo);
  if (filtros.transacao) query.set("transacao", filtros.transacao);
  if (filtros.cidade) query.set("cidade", filtros.cidade);
  if (filtros.bairro) query.set("bairro", filtros.bairro);
  if (filtros.quartos) query.set("quartos", String(filtros.quartos));
  if (filtros.precoMin) query.set("precoMin", String(filtros.precoMin));
  if (filtros.precoMax) query.set("precoMax", String(filtros.precoMax));
  if (filtros.ordem !== "recentes") query.set("ordem", filtros.ordem);
  if (pagina > 1) query.set("pagina", String(pagina));
  const texto = query.toString();
  return texto ? `/imoveis?${texto}` : "/imoveis";
}

export default async function ImoveisPage({
  searchParams: filtrosDaUrl,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const searchParams = await filtrosDaUrl;
  const tipo = (Object.values(TipoImovel) as string[]).includes(
    searchParams.tipo ?? ""
  )
    ? (searchParams.tipo as TipoImovel)
    : undefined;

  const transacao =
    searchParams.transacao === "VENDA" || searchParams.transacao === "LOCACAO"
      ? (searchParams.transacao as Transacao)
      : undefined;

  const cidade = searchParams.cidade?.trim() || undefined;
  const bairro = searchParams.bairro?.trim() || undefined;
  const quartosMin = inteiroPositivo(searchParams.quartos, 10);
  const precoMin = precoDaUrl(searchParams.precoMin);
  const precoMax = precoDaUrl(searchParams.precoMax);
  // Busca livre: limitada a 80 chars para evitar queries abusivas
  const q = searchParams.q?.trim().slice(0, 80) || undefined;
  const ordem: Ordem = ["preco-asc", "preco-desc"].includes(
    searchParams.ordem ?? ""
  )
    ? (searchParams.ordem as Ordem)
    : "recentes";

  // Faixa de preço olha o campo da transação escolhida; sem transação,
  // vale se QUALQUER um dos preços cair na faixa
  const faixa: Prisma.DecimalNullableFilter = {
    ...(precoMin !== undefined ? { gte: precoMin } : {}),
    ...(precoMax !== undefined ? { lte: precoMax } : {}),
  };
  const temFaixa = precoMin !== undefined || precoMax !== undefined;

  const condicoes: Prisma.PropertyWhereInput[] = [];
  if (q) {
    condicoes.push({
      OR: [
        { titulo: { contains: q, mode: "insensitive" } },
        { descricao: { contains: q, mode: "insensitive" } },
        { bairro: { contains: q, mode: "insensitive" } },
        { cidade: { contains: q, mode: "insensitive" } },
        { codigo: { contains: q, mode: "insensitive" } },
      ],
    });
  }
  if (temFaixa) {
    condicoes.push(
      transacao === "LOCACAO"
        ? { precoLocacao: faixa }
        : transacao === "VENDA"
          ? { precoVenda: faixa }
          : { OR: [{ precoVenda: faixa }, { precoLocacao: faixa }] }
    );
  }

  const where: Prisma.PropertyWhereInput = {
    status: "ATIVO",
    ...(tipo ? { tipo } : {}),
    ...(transacao
      ? { transacao: { in: [transacao, "VENDA_LOCACAO"] } }
      : {}),
    ...(cidade ? { cidade } : {}),
    ...(bairro ? { bairro } : {}),
    ...(quartosMin ? { quartos: { gte: quartosMin } } : {}),
    ...(condicoes.length > 0 ? { AND: condicoes } : {}),
  };

  // Ordenação no BANCO (não em memória): obrigatório para a paginação
  // fatiar a lista já na ordem certa. "Sob consulta" (preço null) no fim.
  const orderBy: Prisma.PropertyOrderByWithRelationInput[] =
    ordem === "recentes"
      ? [{ destaque: "desc" }, { atualizadoEm: "desc" }]
      : transacao === "LOCACAO"
        ? [
            {
              precoLocacao: {
                sort: ordem === "preco-asc" ? "asc" : "desc",
                nulls: "last",
              },
            },
          ]
        : [
            {
              precoVenda: {
                sort: ordem === "preco-asc" ? "asc" : "desc",
                nulls: "last",
              },
            },
            {
              precoLocacao: {
                sort: ordem === "preco-asc" ? "asc" : "desc",
                nulls: "last",
              },
            },
          ];

  const [total, cidades, bairros, buscasFrequentes] = await Promise.all([
    prisma.property.count({ where }).catch(() => 0),
    prisma.property
      .findMany({
        where: { status: "ATIVO" },
        select: { cidade: true },
        distinct: ["cidade"],
        orderBy: { cidade: "asc" },
      })
      .then((linhas) => linhas.map((l) => l.cidade))
      .catch(() => []),
    prisma.property
      .findMany({
        where: { status: "ATIVO", ...(cidade ? { cidade } : {}) },
        select: { bairro: true },
        distinct: ["bairro"],
        orderBy: { bairro: "asc" },
      })
      .then((linhas) => linhas.map((l) => l.bairro))
      .catch(() => []),
    // Links fixos para as páginas por intenção (/comprar/casas…). O
    // catálogo filtrado não é indexado (canonical em /imoveis); estes
    // links são a porta de entrada do Google para as buscas reais.
    prisma.property
      .findMany({
        where: { status: "ATIVO" },
        select: { transacao: true, subtipo: true, bairro: true },
      })
      .then((linhas) =>
        paginasDeIntencao(linhas).filter((p) => p.total >= MINIMO_PARA_INDEXAR)
      )
      .catch(() => []),
  ]);

  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const pagina = Math.min(
    inteiroPositivo(searchParams.pagina, 10_000) ?? 1,
    totalPaginas
  );

  const imoveis = await prisma.property
    .findMany({
      where,
      include: { fotos: { orderBy: { ordem: "asc" } } },
      orderBy,
      skip: (pagina - 1) * POR_PAGINA,
      take: POR_PAGINA,
    })
    .then(toPublicPropertyDTOList)
    // Banco indisponível → catálogo vazio com convite ao WhatsApp,
    // em vez de derrubar a página
    .catch(() => []);

  const filtros: FiltrosCatalogo = {
    q,
    tipo,
    transacao,
    cidade,
    bairro,
    quartos: quartosMin,
    precoMin,
    precoMax,
    ordem,
  };

  // A ordenação não conta: ela não filtra nada, só reordena.
  const temFiltro = Boolean(
    q || tipo || transacao || cidade || bairro || quartosMin || temFaixa
  );

  return (
    <>
      <SiteNav whatsappHref={linkWhatsAppGeral()} />

      {/* Fundo levemente azulado: é o que faz o card branco existir como
          objeto. Antes era branco sobre branco e a separação dependia só
          de sombra. O rodapé continua branco e fecha a página. */}
      <div className="bg-fundo">
      <main className="mx-auto max-w-6xl px-4 pb-20 pt-28 md:px-8 md:pt-36">
        <header className="bz-fade-up mb-10">
          <p className="mb-2 flex items-center gap-2 text-[13px] text-secundario">
            <span className="bz-dot" aria-hidden="true" />
            Catálogo completo
          </p>
          <h1 className="text-4xl tracking-tight md:text-5xl">Imóveis</h1>
        </header>

        {/* Comprar / Alugar à vista, e não escondido dentro de "Filtros":
            é a primeira decisão de quem chega ao catálogo. Mantém os
            outros filtros da URL e volta para a primeira página. */}
        <nav aria-label="Comprar ou alugar" className="mb-5 inline-flex rounded-pill border border-black/15 p-1">
          {(
            [
              [undefined, "Todos"],
              ["VENDA", "Comprar"],
              ["LOCACAO", "Alugar"],
            ] as const
          ).map(([valor, rotulo]) => {
            const params = new URLSearchParams();
            for (const [chave, v] of Object.entries(searchParams)) {
              if (typeof v === "string" && v && chave !== "transacao" && chave !== "pagina") {
                params.set(chave, v);
              }
            }
            if (valor) params.set("transacao", valor);
            const ativo = transacao === valor;
            const busca = params.toString();
            return (
              <Link
                key={rotulo}
                href={busca ? `/imoveis?${busca}` : "/imoveis"}
                aria-current={ativo ? "page" : undefined}
                className={`rounded-pill px-4 py-2 text-[13px] font-medium transition-colors ${
                  ativo ? "bg-black text-white" : "text-secundario hover:text-black"
                }`}
              >
                {rotulo}
              </Link>
            );
          })}
        </nav>

        <CatalogoFiltros
          filtros={filtros}
          cidades={cidades}
          bairros={bairros}
          total={total}
        />

        {/* Resultados */}
        {imoveis.length > 0 ? (
          <>
            {/* Título só para leitor de tela. O h1 é "Imóveis" e o título
                de cada card é h3 — sem este h2 o sumário da página pula
                de 1 para 3, e quem navega por títulos (o atalho mais
                usado com leitor de tela) perde a noção de onde começa a
                lista. Na home o mesmo card fica sob "Em destaque", que
                já é h2, e por isso lá o problema não existia. */}
            <h2 className="sr-only">Resultados da busca</h2>
            <div className="grid grid-cols-1 gap-x-6 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
              {imoveis.map((imovel, i) => (
                <PropertyCard
                  key={imovel.id}
                  imovel={imovel}
                  prioridade={i < 3}
                />
              ))}
            </div>

            {totalPaginas > 1 && (
              <nav
                aria-label="Paginação do catálogo"
                className="mt-14 flex items-center justify-center gap-2"
              >
                {pagina > 1 ? (
                  <Link
                    href={urlDaPagina(filtros, pagina - 1)}
                    aria-label="Página anterior"
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-black/15 transition-colors hover:border-black"
                  >
                    <ChevronLeft size={16} aria-hidden="true" />
                  </Link>
                ) : (
                  <span className="flex h-10 w-10 items-center justify-center rounded-full border border-black/8 text-black/25">
                    <ChevronLeft size={16} aria-hidden="true" />
                  </span>
                )}

                {Array.from({ length: totalPaginas }, (_, i) => i + 1).map(
                  (n) => (
                    <Link
                      key={n}
                      href={urlDaPagina(filtros, n)}
                      aria-current={n === pagina ? "page" : undefined}
                      className={`flex h-10 w-10 items-center justify-center rounded-full text-[13px] font-medium transition-colors ${
                        n === pagina
                          ? "bg-black text-white"
                          : "border border-black/15 hover:border-black"
                      }`}
                    >
                      {n}
                    </Link>
                  )
                )}

                {pagina < totalPaginas ? (
                  <Link
                    href={urlDaPagina(filtros, pagina + 1)}
                    aria-label="Próxima página"
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-black/15 transition-colors hover:border-black"
                  >
                    <ChevronRight size={16} aria-hidden="true" />
                  </Link>
                ) : (
                  <span className="flex h-10 w-10 items-center justify-center rounded-full border border-black/8 text-black/25">
                    <ChevronRight size={16} aria-hidden="true" />
                  </span>
                )}
              </nav>
            )}
          </>
        ) : (
          // Era bg-mist; com a página agora em bg-fundo os dois tons se
          // anulavam. O bloco vazio virou superfície branca, como o card.
          <div className="bz-fade-up flex flex-col items-center gap-5 rounded-2xl border border-black/8 bg-white px-6 py-20 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-fundo text-secundario">
              {temFiltro ? (
                <SearchX size={24} strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <Building2 size={24} strokeWidth={1.5} aria-hidden="true" />
              )}
            </span>
            <div>
              {/* DUAS SITUAÇÕES DIFERENTES, e por muito tempo elas
                  dividiram o mesmo texto. "Nenhum imóvel com esses
                  filtros" com o catálogo vazio e nenhum filtro aplicado
                  é simplesmente falso — e é justamente a tela que o
                  visitante encontra no dia da estreia, antes do primeiro
                  anúncio entrar. */}
              <h2 className="mb-2 text-2xl tracking-tight">
                {temFiltro
                  ? "Nenhum imóvel com esses filtros — por enquanto."
                  : "Estamos preparando os primeiros anúncios."}
              </h2>
              <p className="mx-auto max-w-md text-sm leading-relaxed text-secundario">
                {temFiltro
                  ? "Nosso catálogo muda toda semana e nem tudo chega a ser publicado. Conte pelo WhatsApp o que você procura e vamos atrás do imóvel certo para você."
                  : "O catálogo entra no ar em breve. Enquanto isso, conte pelo WhatsApp o que você procura — boa parte do que negociamos nem chega a ser publicado."}
              </p>
            </div>
            <a
              href={linkWhatsAppGeral()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-pill bg-black px-6 py-3 text-[13px] font-medium text-white transition-transform duration-200 ease-premium hover:-translate-y-0.5"
            >
              <MessageCircle
                size={15}
                strokeWidth={2.5}
                aria-hidden="true"
              />
              Falar no WhatsApp
            </a>
          </div>
        )}

        {/* "ME AVISE QUANDO APARECER": quem não achou o imóvel deixa o
            perfil e o WhatsApp, e vira uma lista própria de compradores
            para oferecer cada imóvel novo antes de anunciar. */}
        <section
          aria-labelledby="alerta-titulo"
          className="mx-auto mt-16 max-w-2xl"
        >
          <h2 id="alerta-titulo" className="text-2xl tracking-tight">
            {imoveis.length > 0
              ? "Não achou o imóvel certo?"
              : "Quer ser avisado quando aparecer?"}
          </h2>
          <p className="mb-5 mt-2 text-[15px] text-secundario">
            Conte o que você procura. Nem todo imóvel chega a ser
            publicado, e quem deixa o perfil fica sabendo primeiro.
          </p>
          <FormLead variante="alerta" sugestao={q} />
        </section>

        {buscasFrequentes.length > 0 && (
          <section aria-labelledby="buscas-frequentes" className="mt-20">
            <h2 id="buscas-frequentes" className="mb-4 text-xl tracking-tight">
              Buscas frequentes
            </h2>
            <ul className="flex flex-wrap gap-2">
              {buscasFrequentes.map((p) => (
                <li key={p.caminho}>
                  <Link
                    href={p.caminho}
                    className="inline-block rounded-pill border border-black/15 px-4 py-2 text-[13px] transition-colors hover:border-black"
                  >
                    {rotuloDaPagina(p)}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      </div>

      <SiteFooter />
    </>
  );
}
