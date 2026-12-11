/**
 * Envio de contato pelo NAVEGADOR — usado pelos formulários do site
 * (chat, /anunciar, "me avise quando aparecer").
 *
 * Junta o que todo formulário precisa mandar igual: o consentimento da
 * caixa, a campanha de origem e o id do evento que o Pixel e a
 * Conversions API dividem para contar o lead uma vez só.
 */
import { descreverAtribuicao, lerAtribuicao } from "@/lib/atribuicao";
import { medirLead, novoEventId } from "@/lib/medicao";

export interface DadosLead {
  nome: string;
  whatsapp: string;
  mensagem: string;
  /** "chat", "anunciar", "alerta"… — o painel agrupa por isso. */
  canal: string;
  consentimento: boolean;
  slug?: string | null;
  /** Honeypot: campo invisível que só robô preenche. */
  site?: string;
}

export async function enviarLead(dados: DadosLead): Promise<void> {
  const eventId = novoEventId();
  const atribuicao = descreverAtribuicao(lerAtribuicao());
  const res = await fetch("/api/leads", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      nome: dados.nome,
      whatsapp: dados.whatsapp,
      mensagem: dados.mensagem,
      slug: dados.slug ?? null,
      site: dados.site ?? "",
      consentimento: dados.consentimento,
      origem: atribuicao ? `${dados.canal} · ${atribuicao}` : dados.canal,
      eventId,
    }),
  });
  const corpo = (await res.json().catch(() => null)) as { erro?: string } | null;
  if (!res.ok) throw new Error(corpo?.erro ?? "Não foi possível enviar. Tente de novo.");
  medirLead({ slug: dados.slug ?? null, eventId });
}
