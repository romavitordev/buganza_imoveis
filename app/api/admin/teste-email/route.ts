import { NextResponse } from "next/server";
import { barrarSemSessao } from "@/lib/session";
import { enviarAvisoDeLead } from "@/lib/notificar";
import { limitar } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST — manda um aviso de lead DE TESTE para LEAD_NOTIFY_EMAIL e devolve
 * o diagnóstico do Resend em português.
 *
 * Existe porque o aviso falha em silêncio por desenho (o lead nunca pode
 * se perder por causa do e-mail), e a primeira vez que alguém descobria
 * que o Resend não entregava era quando um cliente reclamava.
 */
export async function POST() {
  const barrado = await barrarSemSessao();
  if (barrado) return barrado;

  // Cada clique gasta um e-mail da cota do Resend
  const limite = await limitar("teste-email", 5, 60 * 60 * 1000);
  if (!limite.permitido) {
    return NextResponse.json(
      { ok: false, motivo: "Muitos testes na última hora. Tente mais tarde." },
      { status: 429 }
    );
  }

  const resultado = await enviarAvisoDeLead({
    nome: "Teste do painel",
    whatsapp: "15999999999",
    mensagem: "E-mail de teste enviado pelo botão em Minha conta. Pode apagar.",
    origem: "teste",
    imovel: null,
  });
  return NextResponse.json(resultado, { status: resultado.ok ? 200 : 502 });
}
