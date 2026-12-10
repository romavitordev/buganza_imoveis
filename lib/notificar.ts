import "server-only";
import { siteUrl } from "@/lib/site-url";
import { MARCA } from "@/lib/marca";

/**
 * Notificação de lead novo por e-mail, via Resend (https://resend.com —
 * 3.000 e-mails/mês no plano gratuito). Sem SDK: a API é um POST simples.
 *
 * Configuração (.env):
 *   RESEND_API_KEY    — chave da conta Resend. Vazio = notificação desligada
 *                       (o lead continua sendo gravado normalmente).
 *   LEAD_NOTIFY_EMAIL — e-mail do corretor que recebe o aviso.
 *   LEAD_NOTIFY_FROM  — remetente (opcional). Sem domínio verificado no
 *                       Resend, use o padrão onboarding@resend.dev.
 *
 * REGRA DE OURO: notificar é acessório — nenhuma falha aqui pode impedir
 * o lead de ser salvo ou o visitante de receber o "ok".
 */

export interface LeadParaNotificar {
  nome: string;
  whatsapp: string;
  mensagem?: string | null;
  origem?: string | null;
  imovel?: { titulo: string; codigo: string; slug: string } | null;
}

/** Telefone do LEAD, para leitura no e-mail: "5511987654321" → "(11) 98765-4321". */
function formatarWhats(digitos: string): string {
  const local = digitos.startsWith("55") ? digitos.slice(2) : digitos;
  const ddd = local.slice(0, 2);
  const numero = local.slice(2);
  if (numero.length < 8) return digitos;
  return `(${ddd}) ${numero.slice(0, numero.length - 4)}-${numero.slice(-4)}`;
}

function escapeHtml(texto: string): string {
  return texto
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function corpoHtml(lead: LeadParaNotificar): string {
  const linhas: string[] = [
    `<p style="margin:0 0 4px"><strong>Nome:</strong> ${escapeHtml(lead.nome)}</p>`,
    `<p style="margin:0 0 4px"><strong>WhatsApp:</strong> ` +
      `<a href="https://wa.me/${lead.whatsapp.startsWith("55") ? lead.whatsapp : `55${lead.whatsapp}`}">` +
      `${formatarWhats(lead.whatsapp)}</a></p>`,
  ];
  if (lead.imovel) {
    linhas.push(
      `<p style="margin:0 0 4px"><strong>Imóvel:</strong> ` +
        `<a href="${siteUrl()}/imoveis/${lead.imovel.slug}">` +
        `${escapeHtml(lead.imovel.titulo)} (${escapeHtml(lead.imovel.codigo)})</a></p>`
    );
  }
  if (lead.mensagem) {
    linhas.push(
      `<p style="margin:12px 0 4px"><strong>Mensagem:</strong></p>` +
        `<blockquote style="margin:0;padding:8px 12px;background:#f4f4f4;border-radius:8px">` +
        `${escapeHtml(lead.mensagem)}</blockquote>`
    );
  }
  if (lead.origem) {
    linhas.push(
      `<p style="margin:12px 0 0;color:#777;font-size:13px">Origem: ${escapeHtml(lead.origem)}</p>`
    );
  }
  return (
    // Cores literais, não tokens do Tailwind: cliente de e-mail não roda CSS
    // do site — o marinho da marca precisa vir escrito no style inline.
    `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#14264A">` +
    `<h2 style="margin:0 0 12px">Novo lead no site 🏠</h2>` +
    linhas.join("") +
    `<p style="margin:16px 0 0"><a href="${siteUrl()}/painel-mis/leads" ` +
    `style="display:inline-block;background:#14264A;color:#fff;padding:10px 18px;` +
    `border-radius:999px;text-decoration:none">Abrir caixa de leads</a></p>` +
    `</div>`
  );
}

export interface ResultadoEnvio {
  ok: boolean;
  /** Explicação em português, para mostrar no painel. */
  motivo: string;
  /** Remetente usado — o teste do painel mostra qual foi. */
  remetente: string;
}

function remetente(): string {
  return process.env.LEAD_NOTIFY_FROM ?? `${MARCA.nome} <onboarding@resend.dev>`;
}

/** Traduz a resposta do Resend no que fazer a respeito. */
function explicarFalha(status: number, corpo: string): string {
  if (status === 401 || (status === 400 && /api key/i.test(corpo))) {
    return "A RESEND_API_KEY na Vercel é inválida ou foi apagada. Gere outra em resend.com → API Keys.";
  }
  if (status === 403 && /domain|verify|testing emails/i.test(corpo)) {
    return (
      "O Resend recusou o remetente. Sem domínio verificado, ele só entrega ao e-mail dono da conta do Resend. " +
      "Verifique o domínio em resend.com → Domains (registros no Registro.br) e preencha LEAD_NOTIFY_FROM na Vercel."
    );
  }
  if (status === 422) return `O Resend recusou o e-mail (dados inválidos): ${corpo.slice(0, 200)}`;
  if (status === 429) return "Limite do plano do Resend atingido. Tente de novo mais tarde.";
  return `O Resend respondeu ${status}: ${corpo.slice(0, 200)}`;
}

/** Envia o aviso e devolve o diagnóstico. Nunca lança. */
export async function enviarAvisoDeLead(
  lead: LeadParaNotificar
): Promise<ResultadoEnvio> {
  const apiKey = process.env.RESEND_API_KEY;
  const para = process.env.LEAD_NOTIFY_EMAIL;
  const de = remetente();
  if (!apiKey || !para) {
    return {
      ok: false,
      remetente: de,
      motivo: "RESEND_API_KEY ou LEAD_NOTIFY_EMAIL não estão configuradas na Vercel: o aviso está desligado.",
    };
  }

  const assunto = lead.imovel
    ? `Novo lead: ${lead.nome} — ${lead.imovel.codigo}`
    : `Novo lead: ${lead.nome}`;

  try {
    const resposta = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: de,
        to: [para],
        subject: assunto,
        html: corpoHtml(lead),
      }),
      // Aviso não pode segurar a resposta ao visitante indefinidamente.
      signal: AbortSignal.timeout(5000),
    });
    if (!resposta.ok) {
      const corpo = await resposta.text();
      console.error("[notificar] Resend respondeu", resposta.status, corpo);
      return { ok: false, remetente: de, motivo: explicarFalha(resposta.status, corpo) };
    }
    return { ok: true, remetente: de, motivo: `Enviado para ${para}.` };
  } catch (e) {
    console.error("[notificar] falha ao enviar aviso de lead:", e);
    return { ok: false, remetente: de, motivo: "Não deu para falar com o Resend (rede ou tempo esgotado)." };
  }
}

/**
 * Envia o aviso de lead novo. Nunca lança: qualquer erro vira log.
 * Retorna true se o e-mail foi aceito pelo Resend.
 */
export async function notificarLeadNovo(
  lead: LeadParaNotificar
): Promise<boolean> {
  const resultado = await enviarAvisoDeLead(lead);
  if (!resultado.ok) console.info("[notificar]", resultado.motivo);
  return resultado.ok;
}
