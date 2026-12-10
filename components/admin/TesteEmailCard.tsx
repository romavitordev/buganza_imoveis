"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Mail, XCircle } from "lucide-react";

interface Resultado {
  ok: boolean;
  motivo: string;
  remetente?: string;
}

/**
 * "Mandar e-mail de teste": confirma que o aviso de lead novo chega,
 * sem precisar se passar por cliente no chat do site.
 */
export default function TesteEmailCard({ destino }: { destino: string | null }) {
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  async function testar() {
    setEnviando(true);
    setResultado(null);
    try {
      const res = await fetch("/api/admin/teste-email", { method: "POST" });
      const corpo = (await res.json().catch(() => null)) as Resultado | null;
      setResultado(corpo ?? { ok: false, motivo: `Resposta inesperada (${res.status}).` });
    } catch {
      setResultado({ ok: false, motivo: "Sem conexão com o servidor." });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13px] text-secundario">
        {destino ? (
          <>
            Os avisos vão para <strong className="text-black">{destino}</strong>.
            O teste manda um lead de mentira para lá.
          </>
        ) : (
          "Nenhum e-mail de destino configurado (LEAD_NOTIFY_EMAIL)."
        )}
      </p>
      <button
        type="button"
        onClick={testar}
        disabled={enviando}
        className="inline-flex w-fit items-center gap-2 rounded-pill bg-black px-5 py-2.5 text-[13px] font-medium text-white transition-opacity disabled:opacity-60"
      >
        {enviando ? (
          <Loader2 size={14} className="animate-spin" aria-hidden="true" />
        ) : (
          <Mail size={14} aria-hidden="true" />
        )}
        {enviando ? "Enviando…" : "Mandar e-mail de teste"}
      </button>
      {resultado && (
        <div
          role="status"
          className={`flex items-start gap-2 rounded-xl border p-3 text-[13px] ${
            resultado.ok ? "border-black/15" : "border-red-300 bg-red-50"
          }`}
        >
          {resultado.ok ? (
            <CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          ) : (
            <XCircle size={16} className="mt-0.5 shrink-0 text-red-700" aria-hidden="true" />
          )}
          <div>
            <p className="font-medium text-black">
              {resultado.ok ? "Aceito pelo Resend. Confira a caixa de entrada (e o spam)." : "Não foi enviado."}
            </p>
            <p className="mt-1 text-secundario">{resultado.motivo}</p>
            {resultado.remetente && (
              <p className="mt-1 text-[12px] text-secundario">Remetente: {resultado.remetente}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
