/**
 * CONSENTIMENTO DE MEDIÇÃO E ANÚNCIOS (LGPD) — regras compartilhadas
 * entre o navegador (banner, tags) e o servidor (Conversions API).
 *
 * Modelo "nada antes do sim": enquanto a pessoa não aceita, nenhuma tag
 * do Google ou da Meta é carregada e o servidor não envia nada a elas.
 * Quem recusa navega igual, só não é medido.
 *
 * A escolha fica num cookie próprio (e não só no localStorage) porque o
 * SERVIDOR precisa ler: é ele que avisa a Meta do clique de WhatsApp,
 * em /api/contato. Esse cookie é estritamente necessário — guarda a
 * própria resposta ao pedido de consentimento — e por isso não depende
 * de consentimento.
 */

export const COOKIE_CONSENTIMENTO = "bz-consentimento";

/** Seis meses: depois disso a pergunta volta, como pede a boa prática. */
export const VALIDADE_CONSENTIMENTO_DIAS = 180;

export type EscolhaConsentimento = "aceito" | "recusado";

/** Lê a escolha de um cabeçalho Cookie (servidor) ou de document.cookie. */
export function lerConsentimento(
  cookies: string | null | undefined
): EscolhaConsentimento | null {
  if (!cookies) return null;
  for (const parte of cookies.split(";")) {
    const [nome, ...resto] = parte.trim().split("=");
    if (nome === COOKIE_CONSENTIMENTO) {
      const valor = resto.join("=");
      return valor === "aceito" || valor === "recusado" ? valor : null;
    }
  }
  return null;
}

/** Valor de um cookie qualquer pelo nome (para _fbp/_fbc da Meta). */
export function lerCookie(
  cookies: string | null | undefined,
  nome: string
): string | null {
  if (!cookies) return null;
  for (const parte of cookies.split(";")) {
    const [n, ...resto] = parte.trim().split("=");
    if (n === nome) return decodeURIComponent(resto.join("="));
  }
  return null;
}

/**
 * IDs das tags. Vazios = a tag não existe, e se NENHUMA existir o banner
 * também não aparece: sem nada para medir, não há o que perguntar.
 */
export const TAGS = {
  ga4: process.env.NEXT_PUBLIC_GA_ID ?? "",
  googleAds: process.env.NEXT_PUBLIC_GOOGLE_ADS_ID ?? "",
  /** Rótulo da conversão "clique no WhatsApp" (Google Ads → Conversões). */
  googleAdsRotuloWhatsapp: process.env.NEXT_PUBLIC_GOOGLE_ADS_LABEL_WHATSAPP ?? "",
  /** Rótulo da conversão "contato deixado no chat". */
  googleAdsRotuloLead: process.env.NEXT_PUBLIC_GOOGLE_ADS_LABEL_LEAD ?? "",
  metaPixel: process.env.NEXT_PUBLIC_META_PIXEL_ID ?? "",
} as const;

export const ALGUMA_TAG = Boolean(TAGS.ga4 || TAGS.googleAds || TAGS.metaPixel);
