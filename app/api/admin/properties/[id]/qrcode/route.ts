import { NextResponse } from "next/server";
import { toBuffer } from "qrcode";
import { barrarSemSessao } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { siteUrl } from "@/lib/site-url";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Params {
  params: Promise<{ id: string }>;
}

/**
 * GET — QR code (PNG, 1200 px) para a PLACA do imóvel.
 *
 * Aponta para o link curto /p/MIS-0001 com ?utm_source=placa: quem
 * escaneia cai no imóvel, e o contato que vier dali aparece no painel
 * como "placa". O código nunca muda, então a placa impressa vale para
 * sempre, mesmo que o título (e o slug) do anúncio mude.
 */
export async function GET(_request: Request, { params: rotaParams }: Params) {
  const barrado = await barrarSemSessao();
  if (barrado) return barrado;
  const params = await rotaParams;

  const imovel = await prisma.property.findUnique({
    where: { id: params.id },
    select: { codigo: true },
  });
  if (!imovel) {
    return NextResponse.json({ erro: "Imóvel não encontrado." }, { status: 404 });
  }

  const destino =
    `${siteUrl()}/p/${imovel.codigo}` +
    `?utm_source=placa&utm_medium=offline&utm_campaign=${encodeURIComponent(imovel.codigo.toLowerCase())}`;

  const png = await toBuffer(destino, {
    type: "png",
    width: 1200,
    margin: 2,
    errorCorrectionLevel: "H",
    color: { dark: "#14264AFF", light: "#FFFFFFFF" },
  });

  return new NextResponse(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": `attachment; filename="qr-placa-${imovel.codigo}.png"`,
      "Cache-Control": "private, no-store",
    },
  });
}
