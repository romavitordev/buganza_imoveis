"use client";

import { useEffect, useState, type ComponentType } from "react";
import { EVENTO_ABRIR_SUPORTE } from "@/lib/suporte";

/**
 * O CHAT CARREGA DEPOIS DA PÁGINA, E NÃO JUNTO.
 *
 * O ChatWidget tem ~1.000 linhas mais o motor de respostas
 * (lib/chatbot*.ts). Importado direto no layout, ele entrava no
 * JavaScript de TODAS as páginas e disputava a primeira pintura com a
 * foto do imóvel — que é o que o visitante veio ver e o que o Google
 * mede (LCP).
 *
 * Agora ele vira um pedaço separado, baixado quando o navegador fica
 * ocioso (ou no máximo 4 s depois). Se alguém tocar no ícone do chat da
 * navbar antes disso, ele carrega na hora e abre já aberto: o pedido
 * não se perde.
 */
export default function ChatSobDemanda() {
  const [carregar, setCarregar] = useState(false);
  const [abrirAoCarregar, setAbrirAoCarregar] = useState(false);
  const [Chat, setChat] = useState<ComponentType | null>(null);

  useEffect(() => {
    if (!carregar || Chat) return;
    let vivo = true;
    import("@/components/ChatWidget")
      .then((m) => {
        if (vivo) setChat(() => m.default);
      })
      .catch(() => {
        // Sem rede para baixar o chat: o site segue, só sem o widget
      });
    return () => {
      vivo = false;
    };
  }, [carregar, Chat]);

  useEffect(() => {
    if (carregar) return;

    const pedidoDeAbrir = () => {
      setAbrirAoCarregar(true);
      setCarregar(true);
    };
    window.addEventListener(EVENTO_ABRIR_SUPORTE, pedidoDeAbrir);

    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let ocioso: number | undefined;
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    if (w.requestIdleCallback) {
      ocioso = w.requestIdleCallback(() => setCarregar(true), { timeout: 4000 });
    } else {
      temporizador = setTimeout(() => setCarregar(true), 2000);
    }

    return () => {
      window.removeEventListener(EVENTO_ABRIR_SUPORTE, pedidoDeAbrir);
      if (ocioso !== undefined) w.cancelIdleCallback?.(ocioso);
      if (temporizador) clearTimeout(temporizador);
    };
  }, [carregar]);

  // O widget só ouve o evento depois de montado: repete o pedido que
  // chegou antes dele existir. Os efeitos do filho rodam antes dos do
  // pai no mesmo commit, então aqui o ouvinte do ChatWidget já está lá.
  useEffect(() => {
    if (!Chat || !abrirAoCarregar) return;
    window.dispatchEvent(new Event(EVENTO_ABRIR_SUPORTE));
    setAbrirAoCarregar(false);
  }, [Chat, abrirAoCarregar]);

  return Chat ? <Chat /> : null;
}
