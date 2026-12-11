import Link from "next/link";
import { ChevronDown, MessageCircle, Search } from "lucide-react";
import CityScene from "@/components/CityScene";
import SiteNav from "@/components/SiteNav";
import { CIDADE_UF, MARCA } from "@/lib/marca";
import { linkWhatsAppGeral } from "@/lib/whatsapp";

/**
 * Hero fullscreen minimal — recriação em React da landing original.
 * Fundo com cena SVG de prédios, navbar fixa, heading em duas linhas,
 * CTAs em pill e linha de confiança com o CRECI.
 *
 * Dez/2026: a primeira tela dizia o slogan, mas não O QUE nem ONDE — e
 * é tudo o que quem chega de um anúncio lê antes de decidir ficar.
 * Ganhou a linha "Imóveis à venda e para alugar em Sorocaba", o total
 * de imóveis no ar e uma busca rápida que já cai no catálogo filtrado.
 * A busca é um <form method="get"> puro: funciona sem JavaScript.
 */
export default function Hero({ totalImoveis }: { totalImoveis?: number }) {
  const whatsappHref = linkWhatsAppGeral();

  return (
    <div className="bz-page">
      {/* Fundo: cena SVG */}
      <div className="bz-media-wrap bz-anim bz-media-anim" aria-hidden="true">
        <CityScene />
      </div>

      <SiteNav whatsappHref={whatsappHref} animated />

      {/* Espaçador */}
      <div aria-hidden="true" />

      {/* Conteúdo inferior do hero */}
      <div className="bz-footer bz-anim bz-footer-anim">
        <div className="bz-footer-left">
          <p className="bz-hero-eyebrow">
            <span className="bz-dot" aria-hidden="true" />
            Imóveis à venda e para alugar em {MARCA.cidade} e região
          </p>
          <h1 className="bz-heading">
            <span className="bz-line">
              <span className="bz-line-inner">Seu Imóvel,</span>
            </span>
            <span className="bz-line">
              <span className="bz-line-inner">Sem Complicação.</span>
            </span>
          </h1>

          <form
            action="/imoveis"
            method="get"
            role="search"
            aria-label="Buscar imóveis"
            className="bz-busca bz-anim bz-btns-anim"
          >
            <fieldset className="bz-busca-tipo">
              <legend className="sr-only">Quero</legend>
              <label>
                <input type="radio" name="transacao" value="VENDA" defaultChecked />
                <span>Comprar</span>
              </label>
              <label>
                <input type="radio" name="transacao" value="LOCACAO" />
                <span>Alugar</span>
              </label>
            </fieldset>
            <div className="bz-busca-campo">
              <label htmlFor="busca-hero" className="sr-only">
                Bairro ou tipo de imóvel
              </label>
              <input
                id="busca-hero"
                name="q"
                type="search"
                placeholder="Bairro, condomínio ou tipo"
                autoComplete="off"
                maxLength={80}
              />
              <button type="submit" aria-label="Buscar">
                <Search size={16} strokeWidth={2.5} aria-hidden="true" />
              </button>
            </div>
          </form>

          <div className="bz-btn-row bz-anim bz-btns-anim">
            <a
              className="bz-btn bz-btn-primary"
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle size={15} strokeWidth={2.5} aria-hidden="true" />
              Falar no WhatsApp
            </a>
            <Link className="bz-btn bz-btn-secondary" href="/imoveis">
              {totalImoveis && totalImoveis > 1
                ? `Ver os ${totalImoveis} imóveis`
                : "Ver Imóveis"}
            </Link>
          </div>

          {/* Vinha ESCRITO À MÃO aqui — "CRECI 118400 · Sorocaba/SP e
              região" —, então quando o CRECI virou "118.400-F" e o nome
              ganhou "Sorocaba", a home continuou mostrando o número
              antigo enquanto o rodapé já mostrava o novo. Dois valores
              diferentes para o mesmo dado, na mesma página.

              Agora lê de lib/marca.ts, como todo o resto. */}
          <div className="bz-trust bz-anim bz-btns-anim">
            CRECI {MARCA.creci} · {CIDADE_UF} e região
          </div>
        </div>
        {/* O canto inferior direito fica livre de propósito: é onde mora
            o botão flutuante do chat ("Dúvidas?"). */}
      </div>

      {/* Convite sutil ao scroll (só desktop — no mobile o conteúdo já guia) */}
      <a
        href="#destaques"
        className="bz-scroll-hint bz-anim bz-btns-anim"
        aria-label="Ver imóveis em destaque"
      >
        <ChevronDown size={16} strokeWidth={2} aria-hidden="true" />
      </a>
    </div>
  );
}
