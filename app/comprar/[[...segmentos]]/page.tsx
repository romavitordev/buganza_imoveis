import type { Metadata } from "next";
import PaginaIntencao, {
  metadataDaIntencao,
  paramsDaIntencao,
} from "@/components/PaginaIntencao";

// ISR como o resto do site; o painel invalida na hora (lib/revalidate.ts)
export const revalidate = 300;
export const dynamicParams = true;

interface Props {
  params: Promise<{ segmentos?: string[] }>;
}

export function generateStaticParams() {
  return paramsDaIntencao("comprar");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { segmentos } = await params;
  return metadataDaIntencao("comprar", segmentos);
}

export default async function Page({ params }: Props) {
  const { segmentos } = await params;
  return <PaginaIntencao intencao="comprar" segmentos={segmentos} />;
}
