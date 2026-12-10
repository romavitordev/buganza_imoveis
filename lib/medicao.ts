/**
 * EVENTOS PARA GA4, GOOGLE ADS E META PIXEL — lado do navegador.
 *
 * Nunca lança e nunca carrega nada: se a pessoa não aceitou, as tags não
 * existem na página (components/Medicao.tsx) e cada função aqui vira
 * nada. Medição jamais pode quebrar a navegação.
 *
 * Os dois eventos que valem dinheiro (clique no WhatsApp e contato no
 * chat) também saem do SERVIDOR para a Meta (lib/meta-capi.ts), com o
 * mesmo `eventId`: a Meta junta os dois e conta uma vez só. Pelo
 * servidor o evento chega mesmo com bloqueador de anúncio no navegador.
 */

import { TAGS } from "@/lib/consentimento";

type Gtag = (...args: unknown[]) => void;
type Fbq = (...args: unknown[]) => void;

function gtag(): Gtag | null {
  if (typeof window === "undefined") return null;
  const g = (window as unknown as { gtag?: Gtag }).gtag;
  return typeof g === "function" ? g : null;
}

function fbq(): Fbq | null {
  if (typeof window === "undefined") return null;
  const f = (window as unknown as { fbq?: Fbq }).fbq;
  return typeof f === "function" ? f : null;
}

function seguro(fn: () => void) {
  try {
    fn();
  } catch {
    // medição nunca derruba a página
  }
}

/** Id único do evento, compartilhado entre navegador e servidor. */
export function novoEventId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

function conversaoGoogleAds(rotulo: string) {
  const g = gtag();
  if (g && TAGS.googleAds && rotulo) {
    g("event", "conversion", { send_to: `${TAGS.googleAds}/${rotulo}` });
  }
}

/** Clique em qualquer botão de WhatsApp (todos passam por /api/contato). */
export function medirCliqueWhatsApp(dados: {
  contexto: string;
  slug?: string | null;
  eventId: string;
}) {
  seguro(() => {
    gtag()?.("event", "clique_whatsapp", {
      contexto: dados.contexto,
      ...(dados.slug ? { imovel: dados.slug } : {}),
    });
    conversaoGoogleAds(TAGS.googleAdsRotuloWhatsapp);
    fbq()?.(
      "track",
      "Contact",
      dados.slug ? { content_ids: [dados.slug], content_type: "home_listing" } : {},
      { eventID: dados.eventId }
    );
  });
}

/** Contato deixado no chat e gravado com sucesso. */
export function medirLead(dados: { slug?: string | null; eventId: string }) {
  seguro(() => {
    gtag()?.("event", "generate_lead", {
      origem: "chat",
      ...(dados.slug ? { imovel: dados.slug } : {}),
    });
    conversaoGoogleAds(TAGS.googleAdsRotuloLead);
    fbq()?.(
      "track",
      "Lead",
      dados.slug ? { content_ids: [dados.slug], content_type: "home_listing" } : {},
      { eventID: dados.eventId }
    );
  });
}

/** Página de imóvel aberta: base do remarketing de quem viu e não chamou. */
export function medirImovelVisto(dados: { slug: string }) {
  seguro(() => {
    gtag()?.("event", "view_item", { items: [{ item_id: dados.slug }] });
    fbq()?.("track", "ViewContent", {
      content_ids: [dados.slug],
      content_type: "home_listing",
    });
  });
}

/** Filtro ou busca aplicada no catálogo. */
export function medirBusca(dados: { termo: string }) {
  seguro(() => {
    gtag()?.("event", "search", { search_term: dados.termo.slice(0, 100) });
    fbq()?.("track", "Search", { search_string: dados.termo.slice(0, 100) });
  });
}
