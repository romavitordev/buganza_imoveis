import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { siteUrl } from "@/lib/site-url";
import ChatSobDemanda from "@/components/ChatSobDemanda";
import Medicao from "@/components/Medicao";
import "./globals.css";
import { MARCA, urlFacebook, urlInstagram } from "@/lib/marca";

// Sem a lista de pesos: a Inter é variável, e assim vem UM arquivo
// que cobre do 300 ao 600, em vez de quatro arquivos separados
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default:
      `${MARCA.nome} — Especialistas em Negociações Imobiliárias`,
    template: `%s · ${MARCA.nome}`,
  },
  description:
    `${MARCA.nome}: compra, venda e locação de imóveis residenciais e comerciais em ${MARCA.regiao}. CRECI ${MARCA.creci}. Fale conosco pelo WhatsApp.`,
  applicationName: MARCA.nome,
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: MARCA.nome,
  },
  /**
   * Verificação do Search Console e do Bing Webmaster pela meta tag.
   * O código vem da própria ferramenta ao adicionar o site; vazio = a
   * tag não sai. (Verificar pelo DNS no Registro.br também funciona e
   * dispensa estas variáveis.)
   */
  verification: {
    ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
      ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION }
      : {}),
    ...(process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION
      ? { other: { "msvalidate.01": process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION } }
      : {}),
  },
};

// Dados estruturados do negócio (Google) — telefone fica de fora de
// propósito: o número de WhatsApp é server-only (ver /api/contato)
const negocioJsonLd = {
  "@context": "https://schema.org",
  "@type": "RealEstateAgent",
  name: MARCA.nome,
  description:
    "Compra, venda e locação de imóveis residenciais e comerciais em Sorocaba e região.",
  url: siteUrl(),
  identifier: `CRECI ${MARCA.creci}`,
  logo: `${siteUrl()}/logo.png`,
  image: `${siteUrl()}/opengraph-image`,
  email: MARCA.email,
  areaServed: `${MARCA.regiao}, ${MARCA.uf}`,
  // Perfis oficiais: é o que liga o site ao Instagram e ao Facebook no
  // painel de conhecimento do Google
  sameAs: [urlInstagram(MARCA.instagram), urlFacebook(MARCA.facebook)],
  // Segunda a sábado, 9h às 19h (o mesmo que o chatbot e o FAQ dizem)
  openingHoursSpecification: {
    "@type": "OpeningHoursSpecification",
    dayOfWeek: [
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ],
    opens: "09:00",
    closes: "19:00",
  },
  address: {
    "@type": "PostalAddress",
    addressLocality: MARCA.cidade,
    addressRegion: MARCA.uf,
    addressCountry: "BR",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    // suppressHydrationWarning: o script abaixo escreve data-theme no
    // <html> antes de o React montar, então o atributo que veio do
    // servidor e o que está no DOM divergem — de propósito.
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        {/*
          Tema aplicado ANTES da primeira pintura. Se isto fosse um
          useEffect, quem escolheu o modo escuro veria a página piscar
          branca a cada navegação. É inline e síncrono de propósito.
          Sem preferência salva, segue o sistema operacional.
        */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem("bz-tema");if(t!=="dark"&&t!=="light"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}document.documentElement.dataset.theme=t;}catch(e){}})();`,
          }}
        />
      </head>
      <body className={inter.className}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(negocioJsonLd) }}
        />
        {children}
        <ChatSobDemanda />
        <Medicao />
      </body>
    </html>
  );
}
