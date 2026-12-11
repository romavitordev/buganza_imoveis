import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Health check para o monitor de disponibilidade
 * (.github/workflows/monitor.yml, ou UptimeRobot/Better Stack).
 *
 * Confere as duas coisas que já derrubaram este site sem a página
 * inicial perceber — ela continua respondendo 200 do cache:
 *
 *  - BANCO (Neon): suspende o compute ao estourar o plano gratuito;
 *  - FOTOS (Supabase Storage): projeto gratuito é pausado por
 *    inatividade, e o catálogo inteiro fica sem imagem.
 *
 * 200 quando os dois respondem, 503 quando qualquer um falha. Não expõe
 * detalhe nenhum: nem versão, nem mensagem de erro, nem a URL da foto.
 */

function comPrazo<T>(promessa: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promessa,
    new Promise<T>((_, rejeita) =>
      setTimeout(() => rejeita(new Error("timeout")), ms)
    ),
  ]);
}

export async function GET() {
  const inicio = Date.now();
  let banco: "ok" | "indisponível" = "ok";
  let fotos: "ok" | "indisponível" | "sem fotos" = "sem fotos";

  let urlDeTeste: string | null = null;
  try {
    // Uma capa de imóvel ativo: é exatamente o que o visitante vê
    const capa = await comPrazo<{ url: string } | null>(
      prisma.propertyPhoto.findFirst({
        where: { property: { status: "ATIVO" } },
        orderBy: [{ capa: "desc" }, { ordem: "asc" }],
        select: { url: true },
      }),
      5000
    );
    urlDeTeste = capa?.url ?? null;
  } catch (erro) {
    console.error("[health] banco indisponível:", erro);
    banco = "indisponível";
  }

  if (urlDeTeste && /^https:\/\//.test(urlDeTeste)) {
    try {
      const resposta = await fetch(urlDeTeste, {
        method: "HEAD",
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      });
      fotos = resposta.ok ? "ok" : "indisponível";
      if (!resposta.ok) console.error("[health] foto respondeu", resposta.status);
    } catch (erro) {
      console.error("[health] fotos indisponíveis:", erro);
      fotos = "indisponível";
    }
  }

  const ok = banco === "ok" && fotos !== "indisponível";
  return NextResponse.json(
    { ok, banco, fotos, ms: Date.now() - inicio },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } }
  );
}
