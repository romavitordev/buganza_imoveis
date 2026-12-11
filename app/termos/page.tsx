import type { Metadata } from "next";
import Link from "next/link";
import SiteNav from "@/components/SiteNav";
import SiteFooter from "@/components/SiteFooter";
import { linkWhatsAppGeral } from "@/lib/whatsapp";
import {
  CIDADE_UF,
  CONTROLADOR,
  CONTROLADOR_COMPLETO,
  MARCA,
} from "@/lib/marca";

/**
 * TERMOS DE USO.
 *
 * Escrito a partir do que o site faz de verdade, como a política de
 * privacidade. PRECISA DE REVISÃO JURÍDICA antes de ser tratado como
 * definitivo (mesmo pedido do item 2.7 do CHECKLIST-DEPLOY): em especial
 * o trecho sobre preço e disponibilidade, por causa do art. 30 do CDC
 * (a oferta suficientemente precisa vincula o fornecedor).
 */

export const metadata: Metadata = {
  title: "Termos de Uso",
  description: `Regras de uso do site da ${MARCA.nome}: anúncios, atendimento, chat e conteúdo.`,
  alternates: { canonical: "/termos" },
};

const ATUALIZADO_EM = "10 de dezembro de 2026";

function Secao({
  id,
  titulo,
  children,
}: {
  id: string;
  titulo: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="mb-1 text-xl font-medium tracking-tight text-black">
        {titulo}
      </h2>
      {children}
    </section>
  );
}

const Forte = ({ children }: { children: React.ReactNode }) => (
  <strong className="font-medium text-black">{children}</strong>
);

const linkCls =
  "underline decoration-black/30 underline-offset-2 hover:decoration-black";

export default function TermosPage() {
  return (
    <>
      <SiteNav whatsappHref={linkWhatsAppGeral()} />

      <main className="mx-auto max-w-3xl px-4 pb-24 pt-28 md:px-8 md:pt-36">
        <header className="bz-fade-up mb-10">
          <p className="mb-2 flex items-center gap-2 text-[13px] text-secundario">
            <span className="bz-dot" aria-hidden="true" />
            Transparência
          </p>
          <h1 className="text-4xl tracking-tight md:text-5xl">Termos de Uso</h1>
          <p className="mt-3 text-[13px] text-secundario">
            Última atualização: {ATUALIZADO_EM}
          </p>
        </header>

        <div className="flex flex-col gap-8 text-[15px] leading-relaxed text-secundario">
          <Secao id="tu-quem" titulo="Quem somos">
            <p>
              Este site é da <Forte>{MARCA.nome}</Forte>, imobiliária com
              CRECI {MARCA.creci}, em {CIDADE_UF}
              {CONTROLADOR_COMPLETO
                ? ` (${CONTROLADOR.razaoSocial}, CNPJ ${CONTROLADOR.cnpj})`
                : ""}
              . Ele serve para apresentar os imóveis que intermediamos e
              para você falar com a gente.
            </p>
            <p>Usar o site não exige cadastro e é gratuito.</p>
          </Secao>

          <Secao id="tu-anuncios" titulo="Os anúncios">
            <p>
              Fotos, descrições, áreas e valores vêm dos proprietários e
              são revisados por nós. Atualizamos os anúncios com
              frequência, mas um imóvel pode ter sido negociado ou ter
              mudado de condição pouco antes da sua visita.{" "}
              <Forte>
                Antes de qualquer proposta, o corretor confirma com você
                disponibilidade, valores e condições.
              </Forte>
            </p>
            <p>
              Por segurança dos proprietários, o site mostra só o bairro.
              O endereço completo é passado no agendamento da visita.
            </p>
            <p>
              Achou alguma informação errada? Avise pelo WhatsApp ou por{" "}
              <a href={`mailto:${MARCA.email}`} className={linkCls}>
                {MARCA.email}
              </a>
              {" "}e corrigimos.
            </p>
          </Secao>

          <Secao id="tu-atendimento" titulo="Atendimento e chat">
            <p>
              O <Forte>{MARCA.assistente}</Forte>, no canto da tela, é um
              assistente automático: responde dúvidas gerais e encaminha
              para o WhatsApp. As respostas dele não substituem a
              orientação do corretor, nem valem como proposta.
            </p>
            <p>
              Ao tocar em um botão de WhatsApp, você sai do site e a
              conversa segue no aplicativo da Meta, com as regras dele.
            </p>
          </Secao>

          <Secao id="tu-conteudo" titulo="Fotos e textos">
            <p>
              As fotos e os textos dos anúncios são nossos ou dos
              proprietários, que nos autorizaram a usá-los.{" "}
              <Forte>
                Não é permitido copiá-los para outros anúncios ou sites
              </Forte>{" "}
              sem autorização por escrito. Compartilhar o link de um
              imóvel, claro, pode e deve.
            </p>
            <p>
              Também não é permitido usar robôs para copiar o catálogo em
              massa, tentar acessar áreas restritas ou atrapalhar o
              funcionamento do site.
            </p>
          </Secao>

          <Secao id="tu-privacidade" titulo="Seus dados">
            <p>
              Como tratamos o que você nos informa está na{" "}
              <Link href="/privacidade" className={linkCls}>
                Política de Privacidade
              </Link>
              .
            </p>
          </Secao>

          <Secao id="tu-mudancas" titulo="Mudanças e lei aplicável">
            <p>
              Podemos atualizar estes termos; a data no topo indica a
              versão vigente. Eles seguem a lei brasileira, incluindo o
              Código de Defesa do Consumidor.
            </p>
          </Secao>

          <div className="mt-2">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-pill border border-black/30 px-6 py-3 text-[13px] font-medium text-black transition-colors hover:border-black"
            >
              Voltar ao início
            </Link>
          </div>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
