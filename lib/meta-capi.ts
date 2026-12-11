import "server-only";
import { lerConsentimento, lerCookie, TAGS } from "@/lib/consentimento";
import { ipDaRequisicao } from "@/lib/ratelimit";

/**
 * CONVERSIONS API DA META — o clique de WhatsApp e o lead, pelo servidor.
 *
 * Por que além do Pixel: bloqueador de anúncio e o Safari derrubam boa
 * parte dos eventos do navegador. O mesmo evento sai daqui com o mesmo
 * `event_id` do Pixel, e a Meta conta uma vez só.
 *
 * Só envia quando TUDO isto vale:
 *  - META_CAPI_TOKEN e NEXT_PUBLIC_META_PIXEL_ID configurados;
 *  - a pessoa aceitou a medição (cookie bz-consentimento=aceito).
 * Sem isso, não faz nada. Nunca lança e tem timeout curto: anúncio não
 * pode atrasar nem derrubar o contato.
 *
 * NOME E TELEFONE NÃO SAEM DAQUI, nem em hash. O formulário do chat
 * promete usar o contato só para retornar a pessoa; mandar o telefone
 * à Meta, mesmo cifrado, seria outra finalidade. A Meta casa o evento
 * pelos cookies dela (_fbp/_fbc), pelo IP e pelo navegador — o que o
 * consentimento de medição cobre.
 */

const VERSAO = process.env.META_GRAPH_VERSION || "v26.0";

interface EventoMeta {
  request: Request;
  nome: "Contact" | "Lead";
  eventId: string | null;
  slug?: string | null;
}

export async function enviarEventoMeta(evento: EventoMeta): Promise<void> {
  const token = process.env.META_CAPI_TOKEN;
  if (!token || !TAGS.metaPixel) return;

  const cookies = evento.request.headers.get("cookie");
  if (lerConsentimento(cookies) !== "aceito") return;
  // Sem id do navegador, o evento contaria em dobro com o Pixel
  if (!evento.eventId || !/^[\w-]{8,64}$/.test(evento.eventId)) return;

  const ip = ipDaRequisicao(evento.request);
  const userData: Record<string, unknown> = {
    client_ip_address: /^[0-9a-f.:]+$/i.test(ip) ? ip : undefined,
    client_user_agent: evento.request.headers.get("user-agent") ?? undefined,
    fbp: lerCookie(cookies, "_fbp") ?? undefined,
    fbc: lerCookie(cookies, "_fbc") ?? undefined,
  };

  const corpo = {
    data: [
      {
        event_name: evento.nome,
        event_time: Math.floor(Date.now() / 1000),
        event_id: evento.eventId,
        action_source: "website",
        event_source_url: evento.request.headers.get("referer") ?? undefined,
        user_data: userData,
        ...(evento.slug
          ? { custom_data: { content_ids: [evento.slug], content_type: "home_listing" } }
          : {}),
      },
    ],
    ...(process.env.META_TEST_EVENT_CODE
      ? { test_event_code: process.env.META_TEST_EVENT_CODE }
      : {}),
  };

  try {
    const resposta = await fetch(
      `https://graph.facebook.com/${VERSAO}/${TAGS.metaPixel}/events?access_token=${encodeURIComponent(token)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo),
        signal: AbortSignal.timeout(3000),
      }
    );
    if (!resposta.ok) {
      console.error("[meta-capi]", resposta.status, (await resposta.text()).slice(0, 300));
    }
  } catch (erro) {
    console.error("[meta-capi] falha no envio:", erro);
  }
}
