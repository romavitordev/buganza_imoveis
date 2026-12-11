import { NextResponse, after } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  whatsappUrl,
  MENSAGEM_GERAL,
  MENSAGEM_ANUNCIAR,
  mensagemImovel,
  mensagemImovelSemPreco,
} from "@/lib/whatsapp-server";
import { registrarEventoUnico, origemDoReferer } from "@/lib/analytics";
import { limitar, ipDaRequisicao } from "@/lib/ratelimit";
import { enviarEventoMeta } from "@/lib/meta-capi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Redirecionador de contato do WhatsApp.
 *
 * O número e as mensagens são montados AQUI, no servidor, e a resposta é um
 * 302 para wa.me. O navegador só conhece /api/contato?ctx=... — o número
 * jamais chega ao bundle do cliente nem ao "inspecionar".
 *
 * Para ctx=imovel, o clique é contabilizado no servidor (mais confiável que
 * o beacon do cliente), com a mesma deduplicação por dispositivo/dia.
 */
export async function GET(request: Request) {
  // Cada chamada com ctx=imovel faz uma consulta e grava um evento. Sem
  // teto, um laço simples enche a tabela de analytics e suja a métrica
  // de cliques que os donos usam para decidir o que anunciar. O limite é
  // FOLGADO de propósito: é um clique de humano querendo conversar, e
  // ninguém legítimo abre 30 conversas por minuto.
  const limite = await limitar(`contato:${ipDaRequisicao(request)}`, 30, 60_000);
  if (!limite.permitido) {
    return NextResponse.json(
      { erro: "Muitas tentativas. Tente novamente em instantes." },
      { status: 429, headers: { "Retry-After": String(limite.liberaEmSegundos) } }
    );
  }

  const { searchParams } = new URL(request.url);
  const ctx = searchParams.get("ctx") ?? "geral";
  const slug = searchParams.get("slug");

  let mensagem = MENSAGEM_GERAL;

  if (ctx === "anunciar") {
    mensagem = MENSAGEM_ANUNCIAR;
  } else if (ctx === "imovel" && slug) {
    try {
      const imovel = await prisma.property.findUnique({
        where: { slug },
        select: {
          id: true,
          titulo: true,
          codigo: true,
          status: true,
          // Só para escolher a mensagem: com preço na tela o botão diz
          // "Agendar uma visita"; sem preço, "Consultar valor". O texto
          // que chega ao corretor tem que ser o mesmo pedido que a
          // pessoa achou que estava fazendo.
          precoVenda: true,
          precoLocacao: true,
        },
      });
      if (imovel && imovel.status === "ATIVO") {
        const temPreco =
          imovel.precoVenda !== null || imovel.precoLocacao !== null;
        mensagem = temPreco
          ? mensagemImovel(imovel.titulo, imovel.codigo)
          : mensagemImovelSemPreco(imovel.titulo, imovel.codigo);
        await registrarEventoUnico(
          request,
          imovel.id,
          "CLIQUE_WHATSAPP",
          origemDoReferer(request)
        );
      }
    } catch (e) {
      // Falha ao buscar/registrar não pode impedir o contato: segue com a
      // mensagem geral.
      console.error("[contato]", e);
    }
  }

  // Conversão para a Meta pelo servidor — só com consentimento e token
  // (ver lib/meta-capi.ts). `after` roda depois do redirect sair: o
  // visitante não espera a Meta responder para abrir o WhatsApp.
  after(() =>
    enviarEventoMeta({
      request,
      nome: "Contact",
      eventId: searchParams.get("eid"),
      slug: ctx === "imovel" ? slug : null,
    })
  );

  return NextResponse.redirect(whatsappUrl(mensagem), 302);
}
