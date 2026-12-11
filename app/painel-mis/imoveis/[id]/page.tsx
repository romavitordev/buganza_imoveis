import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { exigirSessao } from "@/lib/session";
import type { AdminProperty } from "@/lib/admin-types";
import PropertyForm from "@/components/admin/PropertyForm";
import PhotoManager from "@/components/admin/PhotoManager";
import QualidadeAnuncio from "@/components/admin/QualidadeAnuncio";
import VideoManager from "@/components/admin/VideoManager";
import { MARCA } from "@/lib/marca";
import { QrCode } from "lucide-react";

export const dynamic = "force-dynamic";

export const metadata = {
  title: `Editar imóvel · ${MARCA.painel}`,
  robots: { index: false, follow: false },
};

export default async function EditarImovelPage({
  params: rotaParams,
}: {
  params: Promise<{ id: string }>;
}) {
  await exigirSessao(); // defense in depth além do middleware
  const params = await rotaParams;
  const p = await prisma.property.findUnique({
    where: { id: params.id },
    include: { fotos: { orderBy: { ordem: "asc" } } },
  });

  if (!p) notFound();

  const property: AdminProperty = {
    id: p.id,
    codigo: p.codigo,
    slug: p.slug,
    titulo: p.titulo,
    descricao: p.descricao,
    tipo: p.tipo,
    subtipo: p.subtipo,
    transacao: p.transacao,
    status: p.status,
    destaque: p.destaque,
    cidade: p.cidade,
    bairro: p.bairro,
    enderecoMapa: p.enderecoMapa,
    quartos: p.quartos,
    suites: p.suites,
    banheiros: p.banheiros,
    vagas: p.vagas,
    areaM2: p.areaM2,
    areaTerrenoM2: p.areaTerrenoM2,
    precoVenda: p.precoVenda?.toString() ?? null,
    precoLocacao: p.precoLocacao?.toString() ?? null,
    precoInterno: p.precoInterno?.toString() ?? null,
    condominioMensal: p.condominioMensal?.toString() ?? null,
    iptuAnual: p.iptuAnual?.toString() ?? null,
    comodidades: p.comodidades,
    videoUrl: p.videoUrl,
    atualizadoEm: p.atualizadoEm.toISOString(),
    fotos: p.fotos.map((f) => ({
      id: f.id,
      url: f.url,
      storageKey: f.storageKey,
      ordem: f.ordem,
      capa: f.capa,
    })),
    visualizacoes: 0,
    cliquesWhatsApp: 0,
  };

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-12 px-4 py-10 md:px-8">
      <PropertyForm property={property} />
      <QualidadeAnuncio property={property} />
      <section
        aria-labelledby="placa-titulo"
        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-black/10 p-5"
      >
        <div className="max-w-md">
          <h2 id="placa-titulo" className="text-base font-medium tracking-tight">
            QR code para a placa
          </h2>
          <p className="mt-1 text-[13px] text-secundario">
            Leva direto a este imóvel pelo código {property.codigo}, que nunca
            muda. Quem escanear e deixar contato aparece nos Leads com
            origem &quot;placa&quot;. Imprima com pelo menos 10 cm de lado.
          </p>
        </div>
        <a
          href={`/api/admin/properties/${property.id}/qrcode`}
          download
          className="inline-flex items-center gap-2 rounded-pill bg-black px-5 py-2.5 text-[13px] font-medium text-white"
        >
          <QrCode size={15} aria-hidden="true" />
          Baixar QR (PNG)
        </a>
      </section>
      <hr className="border-black/10" />
      <PhotoManager propertyId={property.id} fotosIniciais={property.fotos} />
      <hr className="border-black/10" />
      <VideoManager
        propertyId={property.id}
        videoUrlInicial={property.videoUrl}
      />
    </main>
  );
}
