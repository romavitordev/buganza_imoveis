import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Health check para o monitor de uptime (UptimeRobot, Better Stack…).
 *
 * Responde 200 quando o site E o banco estão de pé, e 503 quando o
 * banco não responde — que é a falha que mais derruba este site (o Neon
 * suspende o compute ao estourar o plano). A página inicial seguiria
 * respondendo 200 do cache nesse caso, e o monitor não perceberia nada.
 *
 * Não expõe detalhe nenhum: nem versão, nem mensagem de erro.
 */
export async function GET() {
  const inicio = Date.now();
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, rejeita) =>
        setTimeout(() => rejeita(new Error("timeout")), 5000)
      ),
    ]);
    return NextResponse.json(
      { ok: true, banco: "ok", ms: Date.now() - inicio },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (erro) {
    console.error("[health] banco indisponível:", erro);
    return NextResponse.json(
      { ok: false, banco: "indisponível" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
