import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import {
  ArrowLeft,
  Bath,
  BedDouble,
  BedSingle,
  Car,
  LandPlot,
  MapPin,
  MessageCircle,
  Ruler,
} from "lucide-react";
import ComodidadesList from "@/components/ComodidadesList";
import ImoveisSemelhantes from "@/components/ImoveisSemelhantes";
import Gallery from "@/components/Gallery";
import SiteNav from "@/components/SiteNav";
import SiteFooter from "@/components/SiteFooter";
import ShareButton from "@/components/ShareButton";
import TrackView from "@/components/TrackView";
import WhatsAppLink from "@/components/WhatsAppLink";
import { prisma } from "@/lib/prisma";
import { siteUrl } from "@/lib/site-url";
import { toPublicPropertyDTO, toPublicPropertyDTOList, capaDoImovel } from "@/lib/dto";
import { ranquearSemelhantes } from "@/lib/semelhantes";
import { linkWhatsAppGeral, linkWhatsAppImovel } from "@/lib/whatsapp";
import { SUBTIPO_LABEL, TIPO_LABEL, TRANSACAO_LABEL } from "@/lib/labels";
import {
  formatarPreco,
  precoLocacaoFormatado,
} from "@/lib/format";
import { MARCA } from "@/lib/marca";
import { descricaoSeoImovel, tituloSeoImovel } from "@/lib/seo";
import { custoMensal } from "@/lib/financiamento";
import SimuladorFinanciamento from "@/components/SimuladorFinanciamento";

// ISR por slug: gerada sob demanda e servida do cache; mutações no admin
// invalidam via revalidatePath (lib/revalidate.ts)
export const revalidate = 300;
export const dynamicParams = true;

// Sem generateStaticParams o Next renderiza a rota a cada request
// (Cache-Control: no-store) — com ele, os ativos são pré-gerados no build
// e novos slugs entram no cache sob demanda
export async function generateStaticParams() {
  const imoveis = await prisma.property
    .findMany({ where: { status: "ATIVO" }, select: { slug: true } })
    // Banco fora do ar no build → nenhuma pré-gerada; todas sob demanda
    .catch(() => []);
  return imoveis.map(({ slug }) => ({ slug }));
}

interface PageProps {
  params: Promise<{ slug: string }>;
}

/**
 * O CÓDIGO DO IMÓVEL TAMBÉM ABRE A PÁGINA.
 *
 * O endereço "bonito" continua sendo o principal, porque as palavras
 * dele ("casa-terrea-condominio-ibiti-do-paco") são sinal de busca para
 * o Google. Mas ele nasce do título, e um dia alguém vai querer ajustar
 * um título — e todo link já enviado no WhatsApp morreria junto.
 *
 * Por isso /imoveis/MIS-0001 abre o mesmo imóvel. O código é gerado uma
 * vez, na criação, e não muda nunca: é o link seguro para divulgar.
 * Chegando por ele, o visitante é redirecionado para o endereço
 * canônico — o Google vê uma página só, e a barra de endereço mostra a
 * versão com as palavras.
 */
const PADRAO_CODIGO = /^[a-z]{2,4}-\d{3,}$/i;

const buscarPorCodigo = cache(async (codigo: string) => {
  return prisma.property.findUnique({
    where: { codigo: codigo.toUpperCase() },
    select: { slug: true, status: true },
  });
});

// cache(): generateMetadata e a página pedem o mesmo imóvel na mesma
// renderização — deduplica para uma única query
const buscarImovelAtivo = cache(async (slug: string) => {
  const property = await prisma.property.findUnique({
    where: { slug },
    include: { fotos: { orderBy: { ordem: "asc" } } },
  });
  // Imóvel inexistente ou fora do ar → 404 (não vaza pausados/vendidos)
  if (!property || property.status !== "ATIVO") return null;
  return toPublicPropertyDTO(property);
});

/**
 * Se o que veio na URL for um código, manda para o endereço canônico.
 *
 * Redirect permanente (308) de propósito: diz ao Google que o endereço
 * definitivo é o outro, então o código não disputa posição com a página
 * de verdade nem vira conteúdo duplicado.
 *
 * Imóvel pausado ou vendido NÃO redireciona — cai no 404 normal, como
 * já acontece pelo slug. Redirecionar revelaria que o código existe.
 */
async function redirecionarSeForCodigo(valor: string) {
  if (!PADRAO_CODIGO.test(valor)) return;
  const achado = await buscarPorCodigo(valor);
  if (achado && achado.status === "ATIVO") {
    permanentRedirect(`/imoveis/${achado.slug}`);
  }
}


export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  // notFound() AQUI (antes do streaming do loading.tsx) garante status 404
  // de verdade para slugs inexistentes — sem soft-404 para o Google.
  await redirecionarSeForCodigo(slug);
  const imovel = await buscarImovelAtivo(slug);
  if (!imovel) notFound();

  const capa = capaDoImovel(imovel);
  const titulo = tituloSeoImovel(imovel);
  const descricao = descricaoSeoImovel({
    ...imovel,
    tipoRotulo: imovel.subtipo
      ? SUBTIPO_LABEL[imovel.subtipo]
      : TIPO_LABEL[imovel.tipo],
  });
  const caminho = `/imoveis/${imovel.slug}`;

  return {
    title: titulo,
    description: descricao,
    // Canonical explícito: o mesmo imóvel também abre pelo código
    // (/imoveis/MIS-0001, que redireciona) e com ?utm_… de anúncio.
    // Todas as variações contam para uma página só.
    alternates: { canonical: caminho },
    openGraph: {
      type: "website",
      url: caminho,
      title: `${titulo} · ${MARCA.nome}`,
      description: descricao,
      ...(capa ? { images: [{ url: capa.url, alt: imovel.titulo }] } : {}),
    },
  };
}

export default async function ImovelPage({ params }: PageProps) {
  const { slug } = await params;
  await redirecionarSeForCodigo(slug);
  const imovel = await buscarImovelAtivo(slug);
  if (!imovel) notFound();

  // Imóveis parecidos: puxa candidatos ATIVOS da mesma cidade e ranqueia
  // por afinidade (lib/semelhantes.ts). Banco fora do ar → seção some.
  const semelhantes = await prisma.property
    .findMany({
      where: {
        status: "ATIVO",
        cidade: imovel.cidade,
        slug: { not: imovel.slug },
      },
      include: { fotos: { orderBy: { ordem: "asc" } } },
      orderBy: { atualizadoEm: "desc" },
      take: 12,
    })
    .then(toPublicPropertyDTOList)
    .then((lista) => ranquearSemelhantes(imovel, lista, 3))
    .catch(() => []);

  const whatsappHref = linkWhatsAppImovel(imovel.slug);
  const precoVenda = formatarPreco(imovel.precoVenda);
  const precoLocacao = precoLocacaoFormatado(imovel);
  const temPreco = Boolean(precoVenda) || Boolean(precoLocacao);
  /**
   * O CTA sobe um degrau em relação ao card do catálogo.
   *
   * Lá o botão é "Falar sobre este imóvel" — compromisso baixo, serve
   * para trazer a pessoa até aqui. Quem chegou nesta página já viu
   * fotos, preço e ficha; o próximo passo real dela é ver o imóvel.
   *
   * "Tenho interesse — chamar no WhatsApp" era fraco por três motivos:
   * descrevia um sentimento em vez de uma ação, repetia no texto o
   * canal que o ícone já mostra, e as duas orações quebravam o botão em
   * duas linhas dentro da coluna lateral.
   *
   * Sem preço o convite continua sendo outro: ali o que trava a pessoa
   * é não saber quanto custa, e visita é uma pergunta pra depois.
   */
  const rotuloCta = temPreco ? "Agendar uma visita" : "Consultar valor";

  // Custos recorrentes ficam junto do preço (é a conta que o comprador faz)
  const custos = [
    formatarPreco(imovel.condominioMensal)
      ? `Condomínio ${formatarPreco(imovel.condominioMensal)}/mês`
      : null,
    formatarPreco(imovel.iptuAnual)
      ? `IPTU ${formatarPreco(imovel.iptuAnual)}/ano`
      : null,
  ].filter(Boolean);

  // A conta que o cliente faz de cabeça: quanto sai por mês, de verdade.
  // Aluguel + condomínio + IPTU/12 na locação; só os fixos na venda.
  const numero = (v: string | null) => (v ? Number(v) : null);
  const totalLocacao = imovel.precoLocacao
    ? custoMensal({
        aluguel: numero(imovel.precoLocacao),
        condominio: numero(imovel.condominioMensal),
        iptuAnual: numero(imovel.iptuAnual),
      })
    : null;
  const fixosVenda =
    imovel.precoVenda && !imovel.precoLocacao
      ? custoMensal({
          condominio: numero(imovel.condominioMensal),
          iptuAnual: numero(imovel.iptuAnual),
        })
      : null;

  // Só os números do imóvel — tipo/transação/localização vivem no cabeçalho
  const caracteristicas = [
    imovel.quartos !== null
      ? { icone: BedDouble, rotulo: "Quartos", valor: String(imovel.quartos) }
      : null,
    imovel.suites !== null && imovel.suites > 0
      ? { icone: BedSingle, rotulo: "Suítes", valor: String(imovel.suites) }
      : null,
    imovel.banheiros !== null
      ? { icone: Bath, rotulo: "Banheiros", valor: String(imovel.banheiros) }
      : null,
    imovel.vagas !== null
      ? { icone: Car, rotulo: "Vagas", valor: String(imovel.vagas) }
      : null,
    imovel.areaM2 !== null
      ? {
          icone: Ruler,
          rotulo: imovel.areaTerrenoM2 !== null ? "Área útil" : "Área",
          valor: `${imovel.areaM2} m²`,
        }
      : null,
    imovel.areaTerrenoM2 !== null
      ? {
          icone: LandPlot,
          rotulo: "Área do terreno",
          valor: `${imovel.areaTerrenoM2} m²`,
        }
      : null,
  ].filter(
    (c): c is { icone: typeof BedDouble; rotulo: string; valor: string } =>
      c !== null
  );

  // Dados estruturados (Google) — melhora a exibição nos resultados de busca
  const capa = capaDoImovel(imovel);
  const urlImovel = `${siteUrl()}/imoveis/${imovel.slug}`;
  // Uma oferta por preço publicado: venda e/ou aluguel mensal
  const ofertas = [
    imovel.precoVenda
      ? {
          "@type": "Offer",
          name: "Venda",
          price: Number(imovel.precoVenda),
          priceCurrency: "BRL",
          url: urlImovel,
        }
      : null,
    imovel.precoLocacao
      ? {
          "@type": "Offer",
          name: "Locação",
          price: Number(imovel.precoLocacao),
          priceCurrency: "BRL",
          url: urlImovel,
          priceSpecification: {
            "@type": "UnitPriceSpecification",
            price: Number(imovel.precoLocacao),
            priceCurrency: "BRL",
            unitCode: "MON",
          },
        }
      : null,
  ].filter(Boolean);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "RealEstateListing",
    name: imovel.titulo,
    url: urlImovel,
    identifier: imovel.codigo,
    description: imovel.descricao.replace(/\s+/g, " ").slice(0, 300),
    // Até 6 fotos: o Google usa mais de uma proporção quando tem opção
    image: imovel.fotos.slice(0, 6).map((f) => f.url),
    // Só bairro e cidade: o endereço completo é uso interno (lib/dto.ts)
    address: {
      "@type": "PostalAddress",
      addressLocality: imovel.cidade,
      addressRegion: MARCA.uf,
      addressCountry: "BR",
    },
    ...(ofertas.length === 1 ? { offers: ofertas[0] } : {}),
    ...(ofertas.length > 1 ? { offers: ofertas } : {}),
    provider: { "@type": "RealEstateAgent", name: MARCA.nome, url: siteUrl() },
  };

  // Breadcrumbs estruturados — o Google mostra "Início › Imóveis › {título}"
  // no lugar da URL crua nos resultados de busca
  const base = siteUrl();
  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Início", item: base },
      {
        "@type": "ListItem",
        position: 2,
        name: "Imóveis",
        item: `${base}/imoveis`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: imovel.titulo,
        item: `${base}/imoveis/${imovel.slug}`,
      },
    ],
  };

  return (
    <>
      <SiteNav whatsappHref={linkWhatsAppGeral()} />
      <TrackView slug={imovel.slug} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      {/* Mesmo fundo do catálogo: sem ele o cartão de preço era branco
          sobre branco e não existia como bloco. */}
      <div className="bg-fundo">
      {/* pb menor no mobile: agora só o CTA fixo ocupa a base, e não
          mais CTA + bottom nav. */}
      <main className="mx-auto max-w-6xl px-4 pb-32 pt-24 md:px-8 md:pb-20 md:pt-36">
        <div className="mb-6 flex items-center justify-between gap-4">
          <Link
            href="/imoveis"
            className="inline-flex items-center gap-2 text-[13px] font-medium text-secundario transition-colors hover:text-black"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Voltar para o catálogo
          </Link>
          <ShareButton titulo={imovel.titulo} />
        </div>

        {/* Cabeçalho do anúncio — identidade completa antes de tudo */}
        <header className="mb-8">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="rounded-pill bg-black px-3 py-1 text-[12px] md:text-[11px] font-medium text-white">
              {imovel.subtipo
                ? SUBTIPO_LABEL[imovel.subtipo]
                : TIPO_LABEL[imovel.tipo]}
            </span>
            <span className="rounded-pill border border-black/15 px-3 py-1 text-[12px] md:text-[11px] font-medium text-secundario">
              {TRANSACAO_LABEL[imovel.transacao]}
            </span>
            <span className="text-[12px] md:text-[11px] font-medium uppercase tracking-wide text-secundario">
              Cód. {imovel.codigo}
            </span>
          </div>
          <h1 className="max-w-3xl text-3xl leading-tight tracking-tight md:text-4xl">
            {imovel.titulo}
          </h1>
          <p className="mt-2 flex items-center gap-1.5 text-sm text-secundario">
            <MapPin size={14} aria-hidden="true" />
            {imovel.bairro} · {imovel.cidade}
          </p>
        </header>

        {/* Topo: galeria + card de conversão lado a lado. O card fica
            ancorado ao lado das imagens (não segue o scroll); o conteúdo
            corre em largura cheia abaixo. No mobile, o card vem logo
            depois da galeria. */}
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-12">
          <Gallery
            fotos={imovel.fotos}
            titulo={imovel.titulo}
            videoUrl={imovel.videoUrl}
          />

          {/* Card de conversão: preço, custos, WhatsApp e o formulário de
              contato — tudo que fecha negócio num lugar só */}
          <aside
            aria-label="Preço e contato"
            className="relative overflow-hidden rounded-2xl border border-black/10 bg-white p-6"
          >
            {/* Filete dourado no topo do bloco de preço — é o cartão que
                fecha o negócio, e o dourado marca isso sem virar texto. */}
            <span
              aria-hidden="true"
              className="absolute inset-x-0 top-0 h-[3px] bg-dourado"
            />
            <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
              {precoVenda && (
                <div>
                  <p className="text-[12px] md:text-[11px] font-medium uppercase tracking-wide text-secundario">
                    Venda
                  </p>
                  <p className="bz-num text-3xl font-semibold tracking-tight">
                    {precoVenda}
                  </p>
                </div>
              )}
              {precoLocacao && (
                <div>
                  <p className="text-[12px] md:text-[11px] font-medium uppercase tracking-wide text-secundario">
                    Locação
                  </p>
                  <p className="bz-num text-3xl font-semibold tracking-tight">
                    {precoLocacao}
                  </p>
                </div>
              )}
              {!temPreco && (
                <div>
                  <p className="bz-num text-3xl font-semibold tracking-tight">
                    Sob consulta
                  </p>
                  <p className="mt-1 text-[12px] text-secundario">
                    Chame no WhatsApp — respondemos rápido
                  </p>
                </div>
              )}
            </div>

            {custos.length > 0 && (
              <div className="mt-3 border-t border-black/8 pt-3 text-[12px] text-secundario">
                <p>{custos.join(" · ")}</p>
                {totalLocacao && (
                  <p className="mt-1">
                    Total por mês no aluguel:{" "}
                    <strong className="bz-num text-[14px] text-black">
                      {formatarPreco(Math.round(totalLocacao))}
                    </strong>
                  </p>
                )}
                {fixosVenda && (
                  <p className="mt-1">
                    Custos fixos por mês:{" "}
                    <strong className="bz-num text-[14px] text-black">
                      {formatarPreco(Math.round(fixosVenda))}
                    </strong>
                  </p>
                )}
              </div>
            )}

            {imovel.precoVenda && Number(imovel.precoVenda) > 0 && (
              <SimuladorFinanciamento preco={Number(imovel.precoVenda)} />
            )}

            <WhatsAppLink
              href={whatsappHref}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-pill bg-black px-6 py-4 text-sm font-medium text-white transition-transform duration-200 ease-premium hover:-translate-y-0.5"
            >
              <MessageCircle
                size={16}
                strokeWidth={2.5}
                aria-hidden="true"
              />
              {rotuloCta}
            </WhatsAppLink>
            {/* "Sem compromisso" primeiro, de propósito: é a objeção
                que "agendar" levanta. Um CTA mais forte precisa da
                microcópia que tira o peso dele. */}
            <p className="mt-2 text-center text-[12px] md:text-[11px] text-secundario">
              {temPreco
                ? "Resposta rápida no WhatsApp"
                : "Resposta rápida · atendimento direto com os corretores"}
            </p>

            {/* Ficha de características no próprio card — preenche a coluna
                ao lado da galeria e resume os números do imóvel */}
            {caracteristicas.length > 0 && (
              <div className="mt-6 border-t border-black/10 pt-5">
                <p className="mb-3 text-[12px] md:text-[11px] font-medium uppercase tracking-wide text-secundario">
                  Características
                </p>
                <ul className="grid grid-cols-2 gap-x-4 gap-y-4">
                  {caracteristicas.map(({ icone: Icone, rotulo, valor }) => (
                    <li key={rotulo} className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-mist text-secundario">
                        <Icone size={16} strokeWidth={1.75} aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold leading-tight tracking-tight">
                          {valor}
                        </span>
                        <span className="block truncate text-[12px] md:text-[10px] font-medium uppercase tracking-wide text-secundario">
                          {rotulo}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </aside>
        </div>

        {/* Conteúdo em largura cheia, abaixo da galeria e do card */}
        <div className="mt-12 flex flex-col gap-10 md:mt-14">
            <ComodidadesList valores={imovel.comodidades} />

            <section aria-labelledby="descricao-titulo">
              <h2
                id="descricao-titulo"
                className="mb-3 text-lg font-normal tracking-tight"
              >
                Sobre este imóvel
              </h2>
              <div className="max-w-2xl space-y-3 text-[15px] leading-relaxed text-secundario">
                {imovel.descricao.split(/\n{2,}/).map((paragrafo, i) => (
                  <p key={i}>{paragrafo}</p>
                ))}
              </div>
            </section>

            {/* Mapa: pino exato se o admin preencheu o endereço;
                senão, região do bairro (localização aproximada) */}
            <section aria-labelledby="mapa-imovel-titulo">
              <h2
                id="mapa-imovel-titulo"
                className="mb-3 text-lg font-normal tracking-tight"
              >
                Localização
              </h2>
              <iframe
                /* SEMPRE por bairro, nunca pelo endereço: a URL do
                   iframe vai no HTML e seria legível no "inspecionar".
                   Zoom 14 = quadra/região, sem apontar a casa. */
                src={`https://maps.google.com/maps?q=${encodeURIComponent(
                  `${imovel.bairro}, ${imovel.cidade}, ${MARCA.uf}`
                )}&z=14&output=embed`}
                title={`Mapa de ${imovel.bairro}, ${imovel.cidade}`}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
                className="aspect-video w-full rounded-2xl border border-black/10 grayscale transition-[filter] duration-500 ease-premium hover:grayscale-0"
              />
              <p className="mt-2 text-[12px] text-secundario">
                Localização aproximada ({imovel.bairro}) — o endereço
                completo é passado no atendimento pelo WhatsApp.
              </p>
            </section>
        </div>

        {semelhantes.length > 0 && (
          <div className="mt-16 md:mt-24">
            <ImoveisSemelhantes imoveis={semelhantes} />
          </div>
        )}
      </main>
      </div>

      {/* CTA fixo no mobile. AQUI ELE É A BARRA INFERIOR: nesta página a
          bottom nav se esconde (ver SiteNav), porque as duas somadas à
          navbar comiam 25% da tela e a bottom nav ainda repetia o mesmo
          botão de WhatsApp logo abaixo deste. */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 bg-white/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
        <WhatsAppLink
          href={whatsappHref}
          className="flex items-center justify-center gap-2 rounded-pill bg-black px-6 py-4 text-sm font-medium text-white"
        >
          <MessageCircle
            size={16}
            strokeWidth={2.5}
            aria-hidden="true"
          />
          {rotuloCta}
        </WhatsAppLink>
      </div>

      <SiteFooter />
    </>
  );
}
