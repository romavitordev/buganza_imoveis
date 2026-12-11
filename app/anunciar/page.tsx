import type { Metadata } from "next";
import { Camera, Handshake, LineChart, MessageCircle } from "lucide-react";
import SiteNav from "@/components/SiteNav";
import SiteFooter from "@/components/SiteFooter";
import FormLead from "@/components/FormLead";
import Depoimentos from "@/components/Depoimentos";
import { linkWhatsAppAnunciar, linkWhatsAppGeral } from "@/lib/whatsapp";
import { MARCA } from "@/lib/marca";

/**
 * CAPTAÇÃO: a página para quem quer VENDER ou ALUGAR.
 *
 * Com poucos imóveis no catálogo, conseguir mais imóveis rende mais que
 * trazer mais comprador — e antes desta página o proprietário só tinha
 * um botão que abria o WhatsApp, sem argumento nem formulário. É o
 * destino dos anúncios de captação ("avaliar imóvel Sorocaba").
 *
 * Tudo o que se promete aqui já está escrito em outro lugar do site
 * (FAQ, faixa de proprietários): sem taxa para anunciar, comissão só na
 * conclusão, sem exclusividade forçada.
 */
export const metadata: Metadata = {
  title: `Anuncie seu imóvel em ${MARCA.cidade}`,
  description: `Quer vender ou alugar seu imóvel em ${MARCA.cidade}? A ${MARCA.nome} avalia, fotografa e divulga. Sem taxa para anunciar: você só paga na conclusão do negócio. CRECI ${MARCA.creci}.`,
  alternates: { canonical: "/anunciar" },
};

const PASSOS = [
  {
    icone: LineChart,
    titulo: "Preço certo",
    texto: "Avaliamos com base nos imóveis da região, para não anunciar caro demais nem deixar dinheiro na mesa.",
  },
  {
    icone: Camera,
    titulo: "Anúncio caprichado",
    texto: "Fotos, descrição completa e página própria no site, com o código do imóvel para quem escanear a placa.",
  },
  {
    icone: Handshake,
    titulo: "Negociação e papelada",
    texto: "Filtramos os interessados, acompanhamos as visitas e cuidamos da documentação até a assinatura.",
  },
];

export default function AnunciarPage() {
  return (
    <>
      <SiteNav whatsappHref={linkWhatsAppGeral()} />

      <div className="bg-fundo">
        <main className="mx-auto max-w-6xl px-4 pb-16 pt-28 md:px-8 md:pt-36">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-[1.1fr_1fr] md:items-start">
            <header className="bz-fade-up">
              <p className="mb-2 flex items-center gap-2 text-[13px] text-secundario">
                <span className="bz-dot" aria-hidden="true" />
                Para proprietários
              </p>
              <h1 className="text-4xl leading-tight tracking-tight md:text-5xl">
                Quer vender ou alugar seu imóvel em {MARCA.cidade}?
              </h1>
              <p className="mt-4 max-w-xl text-[16px] leading-relaxed text-secundario">
                Peça uma avaliação sem custo. <strong className="font-medium text-black">Você não paga nada para anunciar</strong>:
                a comissão de corretagem só existe quando o negócio é
                concluído, sem mensalidade e sem exclusividade forçada.
              </p>

              <ul className="mt-8 flex flex-col gap-5">
                {PASSOS.map(({ icone: Icone, titulo, texto }) => (
                  <li key={titulo} className="flex gap-4">
                    <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full border border-black/15">
                      <Icone size={18} aria-hidden="true" />
                    </span>
                    <div>
                      <p className="font-medium">{titulo}</p>
                      <p className="mt-0.5 text-[14px] text-secundario">{texto}</p>
                    </div>
                  </li>
                ))}
              </ul>

              <p className="mt-8 text-[13px] text-secundario">
                {MARCA.nome} · CRECI {MARCA.creci}
              </p>
            </header>

            <section aria-labelledby="form-anunciar" className="bz-fade-up">
              <h2 id="form-anunciar" className="mb-3 text-lg tracking-tight">
                Peça sua avaliação
              </h2>
              <FormLead variante="anunciar" />
              <p className="mt-4 text-center text-[13px] text-secundario">
                Prefere conversar direto?{" "}
                <a
                  href={linkWhatsAppAnunciar()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-black underline underline-offset-2"
                >
                  <MessageCircle size={13} aria-hidden="true" />
                  Chame no WhatsApp
                </a>
              </p>
            </section>
          </div>
        </main>
      </div>

      <Depoimentos />
      <SiteFooter />
    </>
  );
}
