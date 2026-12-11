"use client";

import { useEffect } from "react";
import { registrarVisualizacao } from "@/lib/track";
import { medirImovelVisto } from "@/lib/medicao";

/**
 * Registra 1 visualização por imóvel POR DISPOSITIVO (localStorage —
 * persiste entre visitas). O servidor ainda aplica uma trava diária por
 * hash de IP+navegador, para não inflar mesmo em aba anônima.
 * Renderiza nada.
 */
export default function TrackView({ slug }: { slug: string }) {
  useEffect(() => {
    // GA4/Meta (só existe com consentimento): a cada visita, para o
    // remarketing saber quem viu o imóvel e não chamou
    medirImovelVisto({ slug });
    try {
      const chave = `bz-view-${slug}`;
      if (localStorage.getItem(chave)) return;
      localStorage.setItem(chave, String(Date.now()));
    } catch {
      // localStorage indisponível (modo privado etc.) — o servidor deduplica
    }
    registrarVisualizacao(slug);
  }, [slug]);

  return null;
}
