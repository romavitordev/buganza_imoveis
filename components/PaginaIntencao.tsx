import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageCircle } from "lucide-react";
import PropertyCard from "@/components/PropertyCard";
import FormLead from "@/components/FormLead";
import SiteNav from "@/components/SiteNav";
import SiteFooter from "@/components/SiteFooter";
import { formatarPreco } from "@/lib/format";
import { linkWhatsAppGeral } from "@/lib/whatsapp";
import { siteUrl } from "@/lib/site-url";
import { MARCA } from "@/lib/marca";
import {
  caminhoIntencao,
  lerRecorte,
  rotuloDaPagina,
  type IntencaoTransacao,
} from "@/lib/seo";
import {
  dadosDaIntencao,
  paginasDeIntencaoAtivas,
} from "@/lib/intencao-server";

/**
 * Página por intenção: /comprar, /comprar/casas, /alugar/bairro/horto…
 *
 * Por que existe e quando indexa: ver o comentário grande em lib/seo.ts.
 * As duas rotas (app/comprar e app/alugar) são finas e chamam isto.
 */

export async function paramsDaIntencao(intencao: IntencaoTransacao) {
  const paginas = await paginasDeIntencaoAtivas().catch(() => []);
  return paginas
    .filter((p) => p.intencao === intencao)
    .map((p) => ({ segmentos: p.caminho.split("/").slice(2) }));
}

export async function metadataDaIntencao(
  intencao: IntencaoTransacao,
  segmentos: string[] | undefined
): Promise<Metadata> {
  const recorte = lerRecorte(segmentos);
  if (!recorte) notFound();
  const dados = await dadosDaIntencao(intencao, recorte);
  if (!dados) notFound();

  const caminho = caminhoIntencao(intencao, recorte);
  return {
    title: dados.titulo,
    description: dados.descricao,
    alternates: { canonical: caminho },
    // Com um imóvel só, a página repete a do próprio imóvel: fica fora
    // do índice, mas os links dela continuam sendo seguidos
    robots: dados.indexavel
      ? { index: true, follow: true }
      : { index: false, follow: true },
    openGraph: {
      type: "website",
      url: caminho,
      title: `${dados.titulo} · ${MARCA.nome}`,
      description: dados.descricao,
    },
  };
}

/** "de R$ 450.000 a R$ 990.000" — só com os preços que existem. */
function faixaDePreco(valores: (string | null)[]): string | null {
  const numeros = valores
    .map((v) => (v ? Number(v) : NaN))
    .filter((n) => Number.isFinite(n) && n > 0)
    .sort((a, b) => a - b);
  if (numeros.length === 0) return null;
  const menor = formatarPreco(numeros[0]);
  const maior = formatarPreco(numeros[numeros.length - 1]);
  return menor === maior ? `a partir de ${menor}` : `de ${menor} a ${maior}`;
}

export default async function PaginaIntencao({
  intencao,
  segmentos,
}: {
  intencao: IntencaoTransacao;
  segmentos: string[] | undefined;
}) {
  const recorte = lerRecorte(segmentos);
  if (!recorte) notFound();
  const dados = await dadosDaIntencao(intencao, recorte);
  if (!dados) notFound();

  const caminho = caminhoIntencao(intencao, recorte);
  const base = siteUrl();

  const faixa = faixaDePreco(
    dados.imoveis.map((i) =>
      intencao === "comprar" ? i.precoVenda : i.precoLocacao
    )
  );
  const bairros = Array.from(new Set(dados.imoveis.map((i) => i.bairro)));
  const quantidade =
    dados.imoveis.length === 1
      ? "1 imóvel disponível"
      : `${dados.imoveis.length} imóveis disponíveis`;
  const sufixoPreco = intencao === "alugar" ? " por mês" : "";

  // Links para as outras páginas por intenção: é o que faz o Google
  // descobrir todas a partir de qualquer uma
  const outras = (await paginasDeIntencaoAtivas().catch(() => []))
    .filter((p) => p.caminho !== caminho)
    .slice(0, 12);

  const breadcrumb = [
    { nome: "Início", url: base },
    { nome: intencao === "comprar" ? "Comprar" : "Alugar", url: `${base}/${intencao}` },
    ...(recorte.tipo === "todos" ? [] : [{ nome: dados.rotulo, url: `${base}${caminho}` }]),
  ];

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: breadcrumb.map((b, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: b.nome,
        item: b.url,
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: dados.titulo,
      numberOfItems: dados.imoveis.length,
      itemListElement: dados.imoveis.map((imovel, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: `${base}/imoveis/${imovel.slug}`,
        name: imovel.titulo,
      })),
    },
  ];

  return (
    <>
      <SiteNav whatsappHref={linkWhatsAppGeral()} />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="bg-fundo">
        <main className="mx-auto max-w-6xl px-4 pb-20 pt-28 md:px-8 md:pt-36">
          <nav aria-label="Você está em" className="mb-6 text-[13px] text-secundario">
            <ol className="flex flex-wrap items-center gap-1.5">
              {breadcrumb.map((b, i) => (
                <li key={b.url} className="flex items-center gap-1.5">
                  {i > 0 && <span aria-hidden="true">›</span>}
                  {i === breadcrumb.length - 1 ? (
                    <span aria-current="page">{b.nome}</span>
                  ) : (
                    <Link href={b.url.replace(base, "") || "/"} className="hover:text-black">
                      {b.nome}
                    </Link>
                  )}
                </li>
              ))}
            </ol>
          </nav>

          <header className="mb-10 max-w-3xl">
            <h1 className="text-3xl tracking-tight md:text-5xl">{dados.titulo}</h1>
            <p className="mt-4 text-[15px] leading-relaxed text-secundario">
              {quantidade}
              {faixa ? `, ${faixa}${sufixoPreco}` : ""}
              {recorte.tipo === "bairro" ? "" : `, em ${bairros.join(", ")}`}.
              Cada anúncio tem fotos, ficha completa e atendimento direto
              pelo WhatsApp com a {MARCA.nomeCurto}, CRECI {MARCA.creci}.
            </p>
          </header>

          <h2 className="sr-only">Imóveis</h2>
          <div className="grid grid-cols-1 gap-x-6 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
            {dados.imoveis.map((imovel, i) => (
              <PropertyCard key={imovel.id} imovel={imovel} prioridade={i < 3} />
            ))}
          </div>

          <section className="mt-16 rounded-2xl border border-black/10 bg-white p-6 md:p-8">
            <h2 className="text-xl tracking-tight md:text-2xl">
              Não encontrou o que procura?
            </h2>
            <p className="mb-5 mt-2 max-w-2xl text-[15px] text-secundario">
              Nem todo imóvel que temos está publicado. Conte o que você
              procura e a gente avisa quando aparecer.
            </p>
            <FormLead variante="alerta" />
            <p className="mt-4 text-[13px] text-secundario">Ou, se preferir:</p>
            <a
              href={linkWhatsAppGeral()}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex items-center gap-2 rounded-pill bg-black px-6 py-3 text-[13px] font-medium text-white transition-transform duration-200 ease-premium hover:-translate-y-0.5"
            >
              <MessageCircle size={15} strokeWidth={2.5} aria-hidden="true" />
              Falar no WhatsApp
            </a>
          </section>

          {outras.length > 0 && (
            <section aria-labelledby="buscas-titulo" className="mt-16">
              <h2 id="buscas-titulo" className="mb-4 text-xl tracking-tight">
                Outras buscas em {MARCA.cidade}
              </h2>
              <ul className="flex flex-wrap gap-2">
                {outras.map((p) => (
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
