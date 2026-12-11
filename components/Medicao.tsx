"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Script from "next/script";
import {
  ALGUMA_TAG,
  COOKIE_CONSENTIMENTO,
  TAGS,
  VALIDADE_CONSENTIMENTO_DIAS,
  lerConsentimento,
  type EscolhaConsentimento,
} from "@/lib/consentimento";
import { atribuicaoDaUrl, guardarAtribuicao } from "@/lib/atribuicao";
import { medirCliqueWhatsApp, novoEventId } from "@/lib/medicao";

/**
 * MEDIÇÃO + BANNER DE CONSENTIMENTO.
 *
 * - Sem nenhum ID de tag configurado (NEXT_PUBLIC_GA_ID,
 *   NEXT_PUBLIC_GOOGLE_ADS_ID, NEXT_PUBLIC_META_PIXEL_ID), este
 *   componente não mostra nada e não carrega nada.
 * - Com tags configuradas, pergunta uma vez. Só depois do "Aceitar" o
 *   gtag.js e o Pixel entram na página.
 * - "Preferências de cookies", no rodapé, reabre a pergunta. Quem
 *   retira o consentimento tem os cookies das tags apagados.
 */

/** Evento que o link do rodapé dispara para reabrir o banner. */
export const EVENTO_PREFERENCIAS = "bz:preferencias-cookies";

function gravarEscolha(escolha: EscolhaConsentimento) {
  const segundos = VALIDADE_CONSENTIMENTO_DIAS * 24 * 60 * 60;
  const seguro = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${COOKIE_CONSENTIMENTO}=${escolha}; Max-Age=${segundos}; Path=/; SameSite=Lax${seguro}`;
}

/** Apaga os cookies que o Google e a Meta gravaram (_ga, _gcl, _fbp…). */
function apagarCookiesDasTags() {
  const dominio = window.location.hostname.replace(/^www\./, "");
  for (const parte of document.cookie.split(";")) {
    const nome = parte.split("=")[0].trim();
    if (/^(_ga|_gid|_gat|_gcl|_fbp|_fbc)/.test(nome)) {
      for (const d of ["", `; Domain=${dominio}`, `; Domain=.${dominio}`]) {
        document.cookie = `${nome}=; Max-Age=0; Path=/${d}`;
      }
    }
  }
}

export default function Medicao() {
  const [escolha, setEscolha] = useState<EscolhaConsentimento | null>(null);
  const [carregado, setCarregado] = useState(false);
  const [aberto, setAberto] = useState(false);

  // Escolha salva + origem da visita (primeiro toque)
  useEffect(() => {
    const salva = lerConsentimento(document.cookie);
    setEscolha(salva);
    setCarregado(true);
    if (ALGUMA_TAG && !salva) setAberto(true);

    guardarAtribuicao(
      atribuicaoDaUrl(
        window.location.search,
        document.referrer,
        window.location.hostname,
        salva === "aceito"
      )
    );

    const reabrir = () => setAberto(true);
    window.addEventListener(EVENTO_PREFERENCIAS, reabrir);
    return () => window.removeEventListener(EVENTO_PREFERENCIAS, reabrir);
  }, []);

  /**
   * TODO botão de WhatsApp do site aponta para /api/contato. Em vez de
   * mexer em cada um, um único ouvinte pega o clique, mede, e acrescenta
   * ao link o id do evento — que o servidor repassa à Meta, para os dois
   * lados contarem o mesmo clique uma vez só.
   */
  useEffect(() => {
    function aoClicar(evento: MouseEvent) {
      const alvo = (evento.target as Element | null)?.closest?.("a[href]");
      if (!(alvo instanceof HTMLAnchorElement)) return;
      let url: URL;
      try {
        url = new URL(alvo.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin || url.pathname !== "/api/contato") return;

      const eventId = novoEventId();
      url.searchParams.set("eid", eventId);
      // O navegador segue o href que estiver no link ao fim do clique
      alvo.href = url.pathname + url.search;
      medirCliqueWhatsApp({
        contexto: url.searchParams.get("ctx") ?? "geral",
        slug: url.searchParams.get("slug"),
        eventId,
      });
    }
    document.addEventListener("click", aoClicar, true);
    return () => document.removeEventListener("click", aoClicar, true);
  }, []);

  function decidir(nova: EscolhaConsentimento) {
    const anterior = escolha;
    gravarEscolha(nova);
    setEscolha(nova);
    setAberto(false);
    if (nova === "aceito") {
      // Agora pode guardar o gclid/fbclid do anúncio que trouxe a pessoa
      try {
        sessionStorage.removeItem("bz-atribuicao");
      } catch {
        /* sem sessionStorage */
      }
      guardarAtribuicao(
        atribuicaoDaUrl(window.location.search, document.referrer, window.location.hostname, true)
      );
    }
    if (nova === "recusado" && anterior === "aceito") {
      // As tags já estão carregadas nesta página: apaga o que gravaram e
      // recarrega sem elas
      apagarCookiesDasTags();
      window.location.reload();
    }
  }

  const aceitou = carregado && escolha === "aceito";
  const googleIds = [TAGS.ga4, TAGS.googleAds].filter(Boolean);

  return (
    <>
      {aceitou && googleIds.length > 0 && (
        <>
          <Script
            id="gtag-lib"
            strategy="afterInteractive"
            src={`https://www.googletagmanager.com/gtag/js?id=${googleIds[0]}`}
          />
          <Script id="gtag-config" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;
gtag('consent','default',{ad_storage:'granted',ad_user_data:'granted',ad_personalization:'granted',analytics_storage:'granted'});
gtag('js',new Date());
${googleIds.map((id) => `gtag('config',${JSON.stringify(id)});`).join("\n")}`}
          </Script>
        </>
      )}

      {aceitou && TAGS.metaPixel && (
        <Script id="meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init',${JSON.stringify(TAGS.metaPixel)});fbq('track','PageView');`}
        </Script>
      )}

      {ALGUMA_TAG && aberto && (
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby="consentimento-titulo"
          className="fixed inset-x-3 bottom-3 z-[80] mx-auto max-w-lg rounded-2xl border border-black/10 bg-white p-5 shadow-[0_16px_56px_rgba(0,0,0,0.24)] md:inset-x-auto md:left-6 md:bottom-6"
        >
          <p id="consentimento-titulo" className="text-[15px] font-semibold tracking-tight">
            Podemos medir sua visita?
          </p>
          <p className="mt-2 text-[13px] leading-relaxed text-secundario">
            Usamos cookies do Google e da Meta para saber quais anúncios
            trazem visitas e para mostrar nossos imóveis a quem já se
            interessou. Recusar não muda nada na navegação.{" "}
            <Link
              href="/privacidade#pp-cookies"
              className="underline decoration-black/30 underline-offset-2 hover:text-black"
            >
              Saiba mais
            </Link>
            .
          </p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => decidir("recusado")}
              className="flex-1 rounded-pill border border-black/25 px-5 py-2.5 text-[13px] font-medium transition-colors hover:border-black"
            >
              Recusar
            </button>
            <button
              type="button"
              onClick={() => decidir("aceito")}
              className="flex-1 rounded-pill bg-black px-5 py-2.5 text-[13px] font-medium text-white transition-transform duration-200 ease-premium hover:-translate-y-0.5"
            >
              Aceitar
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/** Link "Preferências de cookies" do rodapé (só aparece se há tags). */
export function LinkPreferenciasCookies({ className }: { className?: string }) {
  if (!ALGUMA_TAG) return null;
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(EVENTO_PREFERENCIAS))}
      className={className}
    >
      Preferências de cookies
    </button>
  );
}
