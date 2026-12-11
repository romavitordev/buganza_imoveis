import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { exigirSessao } from "@/lib/session";
import type { AdminPropertyResumo } from "@/lib/admin-types";
import DashboardTable from "@/components/admin/DashboardTable";
import { MARCA } from "@/lib/marca";

export const dynamic = "force-dynamic";

export const metadata = {
  title: `Dashboard · ${MARCA.painel}`,
  robots: { index: false, follow: false },
};

export default async function AdminDashboardPage() {
  const sessao = await exigirSessao(); // defense in depth além do middleware
  const seteDiasAtras = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const trintaDiasAtras = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [
    properties,
    eventosTotais,
    eventos7d,
    dispositivos7d,
    origens7d,
    eventos30d,
  ] = await Promise.all([
      // `select` em vez de trazer a linha inteira: esta é a única tela
      // que carrega TODOS os imóveis, então cada campo a mais é
      // multiplicado por imóvel. A descrição sozinha respondia por um
      // quarto do peso e a tabela nem a mostra.
      prisma.property.findMany({
        orderBy: { atualizadoEm: "desc" },
        select: {
          id: true, codigo: true, slug: true, titulo: true,
          tipo: true, transacao: true, status: true, destaque: true,
          cidade: true, bairro: true,
          atualizadoEm: true, criadoEm: true,
          // Só a capa. A linha desenha uma miniatura; as outras sete
          // fotos de cada imóvel viajavam à toa.
          fotos: {
            where: { capa: true },
            take: 1,
            select: { id: true, url: true, storageKey: true, ordem: true, capa: true },
          },
        },
      }),
      prisma.propertyEvent.groupBy({
        by: ["propertyId", "tipo"],
        _count: { _all: true },
      }),
      prisma.propertyEvent.groupBy({
        by: ["tipo"],
        where: { criadoEm: { gte: seteDiasAtras } },
        _count: { _all: true },
      }),
      prisma.propertyEvent.groupBy({
        by: ["dispositivo"],
        where: {
          criadoEm: { gte: seteDiasAtras },
          dispositivo: { not: null },
        },
        _count: { _all: true },
      }),
      prisma.propertyEvent.groupBy({
        by: ["origem"],
        where: { criadoEm: { gte: seteDiasAtras }, origem: { not: null } },
        _count: { _all: true },
        orderBy: { _count: { origem: "desc" } },
        take: 3,
      }),
      prisma.propertyEvent.findMany({
        where: { criadoEm: { gte: trintaDiasAtras } },
        select: { tipo: true, criadoEm: true },
      }),
    ]);

  const leadsNovos = await prisma.lead
    .count({ where: { status: "NOVO" } })
    .catch(() => 0);

  // Perguntas ainda na fila (as respondidas/ignoradas somem daqui) —
  // o card leva para /painel-mis/suporte, onde viram resposta do bot
  const perguntasChat = await prisma.chatPergunta
    .findMany({
      where: { status: "NOVA" },
      orderBy: { criadoEm: "desc" },
      take: 5,
      select: { id: true, texto: true, criadoEm: true },
    })
    .catch(() => []);

  // Série diária dos últimos 30 dias (dias sem evento entram zerados)
  const porDia = new Map<string, { visualizacoes: number; cliques: number }>();
  for (let i = 29; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    porDia.set(d.toISOString().slice(0, 10), { visualizacoes: 0, cliques: 0 });
  }
  for (const evento of eventos30d) {
    const dia = evento.criadoEm.toISOString().slice(0, 10);
    const registro = porDia.get(dia);
    if (!registro) continue;
    if (evento.tipo === "VISUALIZACAO") registro.visualizacoes++;
    else registro.cliques++;
  }
  const serie30d = Array.from(porDia.entries()).map(([dia, valores]) => ({
    dia,
    ...valores,
  }));

  const contagem = new Map<string, { views: number; cliques: number }>();
  for (const evento of eventosTotais) {
    const atual = contagem.get(evento.propertyId) ?? { views: 0, cliques: 0 };
    if (evento.tipo === "VISUALIZACAO") atual.views += evento._count._all;
    else atual.cliques += evento._count._all;
    contagem.set(evento.propertyId, atual);
  }

  const serializadas: AdminPropertyResumo[] = properties.map((p) => ({
    id: p.id,
    codigo: p.codigo,
    slug: p.slug,
    titulo: p.titulo,
    tipo: p.tipo,
    transacao: p.transacao,
    status: p.status,
    destaque: p.destaque,
    cidade: p.cidade,
    bairro: p.bairro,
    atualizadoEm: p.atualizadoEm.toISOString(),
    criadoEm: p.criadoEm.toISOString(),
    fotos: p.fotos,
    visualizacoes: contagem.get(p.id)?.views ?? 0,
    cliquesWhatsApp: contagem.get(p.id)?.cliques ?? 0,
  }));

  const totalDispositivos = dispositivos7d.reduce(
    (soma, d) => soma + d._count._all,
    0
  );
  const mobile7d =
    dispositivos7d.find((d) => d.dispositivo === "MOBILE")?._count._all ?? 0;

  const resumo7d = {
    visualizacoes:
      eventos7d.find((e) => e.tipo === "VISUALIZACAO")?._count._all ?? 0,
    cliquesWhatsApp:
      eventos7d.find((e) => e.tipo === "CLIQUE_WHATSAPP")?._count._all ?? 0,
    percentualMobile:
      totalDispositivos > 0
        ? Math.round((mobile7d / totalDispositivos) * 100)
        : null,
    origens: origens7d.map((o) => ({
      origem: o.origem ?? "direto",
      total: o._count._all,
    })),
  };

  // Lembrete até a 2FA ser ativada: senha vazada sozinha não pode bastar
  // para entrar num painel que guarda contatos de clientes
  const conta = await prisma.adminUser
    .findUnique({ where: { id: sessao.sub }, select: { totpAtivadoEm: true } })
    .catch(() => null);
  const semDuasEtapas = conta !== null && !conta.totpAtivadoEm;

  return (
    <>
      {semDuasEtapas && (
        <div className="mx-auto max-w-6xl px-4 pt-6 md:px-8">
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-[13px] text-black"
          >
            <p>
              <strong>Verificação em duas etapas desligada.</strong> Sem ela,
              quem descobrir a senha entra no painel e vê os contatos dos
              clientes.
            </p>
            <Link
              href="/painel-mis/conta#duas-etapas"
              className="rounded-pill bg-black px-4 py-2 text-[12px] font-medium text-white"
            >
              Ativar agora
            </Link>
          </div>
        </div>
      )}
    <DashboardTable
      propertiesIniciais={serializadas}
      resumo7d={resumo7d}
      serie30d={serie30d}
      leadsNovos={leadsNovos}
      perguntasChat={perguntasChat.map((p) => ({
        id: p.id,
        texto: p.texto,
        criadoEm: p.criadoEm.toISOString(),
      }))}
    />
    </>
  );
}
