"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";
import { ImageOff } from "lucide-react";

/**
 * FOTO DE IMÓVEL COM RESERVA.
 *
 * Quando a foto não carrega (Storage fora do ar, arquivo apagado, rede
 * ruim), o navegador mostrava o ícone de imagem quebrada e o texto
 * alternativo POR CIMA da etiqueta do card — o catálogo inteiro virava
 * retângulos vazios com texto sobreposto. Aqui a falha vira um fundo da
 * marca com o tipo do imóvel, do mesmo tamanho da foto.
 *
 * Mesma API do next/image (sempre com `fill`), mais `rotulo`: o que
 * escrever na reserva ("Casa", "Apartamento"). Sem rótulo, só o ícone.
 */
export default function FotoImovel({
  rotulo,
  className,
  alt,
  ...props
}: ImageProps & { rotulo?: string }) {
  // Guarda QUAL endereço falhou, não só "falhou": a galeria reaproveita
  // o mesmo componente trocando o src, e a próxima foto merece tentar
  const [falhouEm, setFalhouEm] = useState<string | null>(null);
  const endereco = typeof props.src === "string" ? props.src : JSON.stringify(props.src);
  const falhou = falhouEm === endereco;

  if (falhou) {
    return (
      <span
        role={alt ? "img" : undefined}
        aria-label={alt ? `${alt} (foto indisponível)` : undefined}
        aria-hidden={alt ? undefined : true}
        className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-mist to-black/[0.06] text-black/35"
      >
        <ImageOff size={28} strokeWidth={1.5} aria-hidden="true" />
        {rotulo && (
          <span className="text-[12px] font-medium tracking-wide">{rotulo}</span>
        )}
      </span>
    );
  }

  return (
    <Image
      {...props}
      alt={alt}
      className={className}
      onError={() => setFalhouEm(endereco)}
    />
  );
}
