"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { enviarLead } from "@/lib/enviar-lead";
import { MARCA } from "@/lib/marca";

/**
 * FORMULÁRIOS DE CONTATO DO SITE, num componente só:
 *
 *  - "anunciar": proprietário pedindo avaliação (página /anunciar);
 *  - "alerta": comprador pedindo aviso quando aparecer o imóvel que ele
 *    procura (catálogo sem resultado, páginas por intenção).
 *
 * Os dois gravam um Lead comum (mesma tela do painel, mesmo e-mail de
 * aviso), com a mensagem montada a partir dos campos e o canal na
 * origem — "anunciar · google / cpc / captacao" — para o painel separar.
 * Consentimento explícito, como no chat.
 */

type Variante = "anunciar" | "alerta";

const campo =
  "w-full rounded-xl border border-black/15 bg-white px-3.5 py-3 text-[15px] text-black outline-none transition-colors focus:border-black";

export default function FormLead({
  variante,
  sugestao,
}: {
  variante: Variante;
  /** Pré-preenche "o que procura" (ex.: a busca que não achou nada). */
  sugestao?: string;
}) {
  const [nome, setNome] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [finalidade, setFinalidade] = useState(variante === "anunciar" ? "vender" : "comprar");
  const [tipo, setTipo] = useState("Casa");
  const [bairro, setBairro] = useState("");
  const [detalhe, setDetalhe] = useState(sugestao ?? "");
  const [autorizou, setAutorizou] = useState(false);
  const [site, setSite] = useState(""); // honeypot
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    const onde = bairro.trim() ? ` em ${bairro.trim()}` : "";
    const mensagem =
      variante === "anunciar"
        ? `Quer ${finalidade} imóvel (${tipo})${onde}. ${detalhe.trim()}`.trim()
        : `Me avise quando aparecer: ${tipo} para ${finalidade}${onde}. ${detalhe.trim()}`.trim();
    try {
      await enviarLead({
        nome,
        whatsapp,
        mensagem: mensagem.slice(0, 500),
        canal: variante,
        consentimento: autorizou,
        site,
      });
      setEnviado(true);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível enviar.");
    } finally {
      setEnviando(false);
    }
  }

  if (enviado) {
    return (
      <div role="status" className="flex items-start gap-3 rounded-2xl border border-black/10 bg-white p-5">
        <CheckCircle2 size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-medium">Recebido!</p>
          <p className="mt-1 text-[14px] text-secundario">
            {variante === "anunciar"
              ? "Vamos te chamar no WhatsApp para combinar a avaliação, em horário comercial."
              : "Assim que aparecer um imóvel com esse perfil, a gente te chama no WhatsApp."}
          </p>
        </div>
      </div>
    );
  }

  const opcoesFinalidade =
    variante === "anunciar"
      ? [
          ["vender", "Vender"],
          ["alugar", "Alugar"],
        ]
      : [
          ["comprar", "Comprar"],
          ["alugar", "Alugar"],
        ];

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-2xl border border-black/10 bg-white p-5 md:p-6">
      <fieldset className="flex gap-2">
        <legend className="mb-2 text-[13px] font-medium">
          {variante === "anunciar" ? "Quero" : "Procuro para"}
        </legend>
        {opcoesFinalidade.map(([valor, rotulo]) => (
          <label key={valor} className="cursor-pointer">
            <input
              type="radio"
              name={`finalidade-${variante}`}
              value={valor}
              checked={finalidade === valor}
              onChange={() => setFinalidade(valor)}
              className="peer sr-only"
            />
            <span className="block rounded-pill border border-black/15 px-4 py-2 text-[13px] font-medium peer-checked:border-black peer-checked:bg-black peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2">
              {rotulo}
            </span>
          </label>
        ))}
      </fieldset>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <label className="flex flex-col gap-1 text-[13px] text-secundario">
          Tipo
          <select value={tipo} onChange={(e) => setTipo(e.target.value)} className={campo}>
            {["Casa", "Apartamento", "Terreno", "Chácara", "Sala ou loja", "Galpão"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[13px] text-secundario">
          Bairro ou condomínio
          <input
            value={bairro}
            onChange={(e) => setBairro(e.target.value)}
            maxLength={80}
            placeholder="Ex.: Campolim"
            className={campo}
          />
        </label>
      </div>

      <label className="flex flex-col gap-1 text-[13px] text-secundario">
        {variante === "anunciar" ? "Conte um pouco do imóvel (opcional)" : "O que não pode faltar? (opcional)"}
        <input
          value={detalhe}
          onChange={(e) => setDetalhe(e.target.value)}
          maxLength={200}
          placeholder={variante === "anunciar" ? "Ex.: 3 quartos, 2 vagas, aceita permuta" : "Ex.: 3 quartos, até R$ 800 mil"}
          className={campo}
        />
      </label>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <label className="flex flex-col gap-1 text-[13px] text-secundario">
          Seu nome
          <input
            required
            minLength={2}
            maxLength={80}
            autoComplete="name"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            className={campo}
          />
        </label>
        <label className="flex flex-col gap-1 text-[13px] text-secundario">
          WhatsApp com DDD
          <input
            required
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            maxLength={20}
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            placeholder="(15) 99999-9999"
            className={campo}
          />
        </label>
      </div>

      {/* Honeypot: invisível para gente, irresistível para robô */}
      <input
        type="text"
        tabIndex={-1}
        autoComplete="off"
        value={site}
        onChange={(e) => setSite(e.target.value)}
        aria-hidden="true"
        className="absolute left-[-9999px] h-0 w-0 opacity-0"
      />

      <label className="flex cursor-pointer items-start gap-2 text-[13px] leading-snug text-secundario">
        <input
          type="checkbox"
          required
          checked={autorizou}
          onChange={(e) => setAutorizou(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-black"
        />
        <span>
          Autorizo a {MARCA.nomeCurto} a me chamar no WhatsApp sobre{" "}
          {variante === "anunciar" ? "a avaliação do meu imóvel" : "imóveis com esse perfil"},
          conforme a{" "}
          <a href="/privacidade" className="underline underline-offset-2">
            política de privacidade
          </a>
          .
        </span>
      </label>

      {erro && (
        <p role="alert" className="text-[13px] font-medium text-black">
          {erro}
        </p>
      )}

      <button
        type="submit"
        disabled={enviando}
        className="mt-1 inline-flex items-center justify-center gap-2 rounded-pill bg-black px-6 py-3.5 text-[14px] font-medium text-white transition-opacity disabled:opacity-60"
      >
        {enviando ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Send size={15} aria-hidden="true" />}
        {variante === "anunciar" ? "Pedir avaliação gratuita" : "Quero ser avisado"}
      </button>
    </form>
  );
}
