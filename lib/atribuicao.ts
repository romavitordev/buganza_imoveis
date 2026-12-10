/**
 * DE ONDE VEIO O VISITANTE — para o lead dizer qual anúncio o trouxe.
 *
 * Guardado no sessionStorage na primeira página da visita (primeiro
 * toque), e enviado junto com o contato deixado no chat. Fica visível no
 * painel de leads e no e-mail de aviso: "via chat · google / cpc / casas-campolim".
 *
 * Dois níveis, por causa da LGPD:
 *  - utm_source/medium/campaign são rótulos de campanha, iguais para
 *    todo mundo que clicou no mesmo anúncio: não identificam ninguém e
 *    são guardados sempre;
 *  - gclid e fbclid são identificadores do clique no Google e na Meta:
 *    só são guardados com consentimento.
 */

const CHAVE = "bz-atribuicao";

export interface Atribuicao {
  source?: string;
  medium?: string;
  campaign?: string;
  gclid?: string;
  fbclid?: string;
}

function curto(valor: string | null): string | undefined {
  const v = valor?.trim().slice(0, 60);
  return v ? v : undefined;
}

/** Lê a URL atual; com `comIdentificadores`, inclui gclid/fbclid. */
export function atribuicaoDaUrl(
  busca: string,
  referrer: string,
  hostAtual: string,
  comIdentificadores: boolean
): Atribuicao | null {
  const params = new URLSearchParams(busca);
  const a: Atribuicao = {
    source: curto(params.get("utm_source")),
    medium: curto(params.get("utm_medium")),
    campaign: curto(params.get("utm_campaign")),
  };
  if (comIdentificadores) {
    a.gclid = curto(params.get("gclid"));
    a.fbclid = curto(params.get("fbclid"));
  }
  // Sem UTM, o anúncio ainda se denuncia pelo identificador de clique
  if (!a.source && params.get("gclid")) a.source = "google";
  if (!a.medium && params.get("gclid")) a.medium = "cpc";
  if (!a.source && params.get("fbclid")) a.source = "meta";
  // Sem nada disso, o domínio de onde a pessoa veio ("instagram.com")
  if (!a.source && referrer) {
    try {
      const host = new URL(referrer).hostname.replace(/^www\./, "");
      if (host && host !== hostAtual.replace(/^www\./, "")) a.source = host.slice(0, 60);
    } catch {
      // referrer malformado: ignora
    }
  }
  return Object.values(a).some(Boolean) ? a : null;
}

/** "google / cpc / casas-campolim" — como aparece no painel. */
export function descreverAtribuicao(a: Atribuicao | null): string | null {
  if (!a) return null;
  const partes = [a.source, a.medium, a.campaign].filter(Boolean);
  const texto = partes.join(" / ");
  const marcas = [a.gclid ? "gclid" : null, a.fbclid ? "fbclid" : null].filter(Boolean);
  const completo = marcas.length ? `${texto} (${marcas.join(", ")})` : texto;
  return completo ? completo.slice(0, 140) : null;
}

/** Guarda só o primeiro toque da visita (não sobrescreve). */
export function guardarAtribuicao(a: Atribuicao | null): void {
  if (!a) return;
  try {
    if (!sessionStorage.getItem(CHAVE)) sessionStorage.setItem(CHAVE, JSON.stringify(a));
  } catch {
    // modo privado ou armazenamento bloqueado: segue sem atribuição
  }
}

export function lerAtribuicao(): Atribuicao | null {
  try {
    const bruto = sessionStorage.getItem(CHAVE);
    return bruto ? (JSON.parse(bruto) as Atribuicao) : null;
  } catch {
    return null;
  }
}
