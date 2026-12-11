import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * LINK CURTO E PERMANENTE DE UM IMÓVEL: /p/MIS-0001
 *
 * É o endereço impresso na placa (QR code) e o que vai nos anúncios.
 * O código nunca muda; o slug muda se o título mudar — por isso a placa
 * aponta para cá e não para /imoveis/<slug>.
 *
 * Mantém a query (?utm_source=placa…): é ela que diz no painel que o
 * contato veio da placa. Por isso esta rota existe à parte, e o
 * redirecionamento não mora na página do imóvel: ler a query lá
 * desligaria o cache (ISR) da página inteira.
 *
 * Imóvel inexistente ou pausado → catálogo, nunca 404 para quem
 * escaneou uma placa.
 */
const PADRAO_CODIGO = /^[a-z]{2,4}-\d{3,}$/i;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ codigo: string }> }
) {
  const { codigo } = await params;
  const url = new URL(request.url);
  const query = url.search;

  let destino = `/imoveis${query}`;
  if (PADRAO_CODIGO.test(codigo)) {
    const imovel = await prisma.property
      .findUnique({
        where: { codigo: codigo.toUpperCase() },
        select: { slug: true, status: true },
      })
      .catch(() => null);
    if (imovel?.status === "ATIVO") destino = `/imoveis/${imovel.slug}${query}`;
  }

  // 302: o destino muda com o tempo (imóvel vendido, slug novo)
  return NextResponse.redirect(new URL(destino, url.origin), 302);
}
