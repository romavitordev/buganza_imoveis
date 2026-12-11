"use client";

import { useId, useState } from "react";
import { Calculator } from "lucide-react";
import { parcelaPrice } from "@/lib/financiamento";
import { formatarPreco } from "@/lib/format";

/**
 * "Quanto fica a parcela?" — a primeira conta de quem vai comprar.
 *
 * Fechado por padrão (<details>), para não competir com o preço e o
 * botão de visita. A taxa é editável e vem num valor redondo, não numa
 * "taxa de mercado": a de verdade muda todo mês e depende do banco e do
 * cliente. A tela diz que é simulação.
 */
export default function SimuladorFinanciamento({ preco }: { preco: number }) {
  const id = useId();
  const [entradaPct, setEntradaPct] = useState(20);
  const [anos, setAnos] = useState(30);
  const [juros, setJuros] = useState(12);

  const entrada = (preco * entradaPct) / 100;
  const parcela = parcelaPrice(preco - entrada, juros, anos * 12);

  const campo =
    "w-full rounded-xl border border-black/15 bg-transparent px-3 py-2 text-[14px] outline-none focus:border-black";

  return (
    <details className="group mt-4 rounded-xl border border-black/10 p-4 open:pb-5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-[13px] font-medium">
        <span className="inline-flex items-center gap-2">
          <Calculator size={15} aria-hidden="true" />
          Simular financiamento
        </span>
        <span aria-hidden="true" className="text-secundario transition-transform group-open:rotate-45">
          +
        </span>
      </summary>

      <div className="mt-4 grid grid-cols-3 gap-3">
        <label className="flex flex-col gap-1 text-[12px] text-secundario" htmlFor={`${id}-entrada`}>
          Entrada (%)
          <input
            id={`${id}-entrada`}
            type="number"
            inputMode="numeric"
            min={0}
            max={90}
            value={entradaPct}
            onChange={(e) => setEntradaPct(Math.min(90, Math.max(0, Number(e.target.value) || 0)))}
            className={campo}
          />
        </label>
        <label className="flex flex-col gap-1 text-[12px] text-secundario" htmlFor={`${id}-anos`}>
          Prazo (anos)
          <input
            id={`${id}-anos`}
            type="number"
            inputMode="numeric"
            min={1}
            max={35}
            value={anos}
            onChange={(e) => setAnos(Math.min(35, Math.max(1, Number(e.target.value) || 1)))}
            className={campo}
          />
        </label>
        <label className="flex flex-col gap-1 text-[12px] text-secundario" htmlFor={`${id}-juros`}>
          Juros (% a.a.)
          <input
            id={`${id}-juros`}
            type="number"
            inputMode="decimal"
            min={0}
            max={30}
            step={0.1}
            value={juros}
            onChange={(e) => setJuros(Math.min(30, Math.max(0, Number(e.target.value) || 0)))}
            className={campo}
          />
        </label>
      </div>

      <p className="mt-4 text-[13px] text-secundario" aria-live="polite">
        Entrada de <strong className="text-black">{formatarPreco(entrada) ?? "R$ 0"}</strong> e
        parcela de{" "}
        <strong className="bz-num text-lg text-black">
          {parcela ? formatarPreco(Math.round(parcela)) : "—"}
        </strong>
        /mês
      </p>
      <p className="mt-2 text-[11px] leading-relaxed text-secundario">
        Simulação pela tabela Price, sem seguros nem taxas do banco. Ajuste
        os juros para os do seu banco. Não é proposta de crédito: a gente
        ajuda a simular com o banco de verdade.
      </p>
    </details>
  );
}
