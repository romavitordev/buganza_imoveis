# Marcelo Imóveis

Catálogo imobiliário completo da **Marcelo Imóveis** (Sorocaba/SP · CRECI 118.400-F), construído com Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS e Prisma.

> O nome da marca mora em [lib/marca.ts](lib/marca.ts) e o site inteiro
> lê de lá — inclusive títulos, e-mails e o emissor do QR da 2FA. Os
> repositórios ainda se chamam `buganza_*` por herança; é cosmético.

**Preços:** os campos públicos `precoVenda` e `precoLocacao` aparecem nos cards e no detalhe (ausentes = "Sob consulta"). Já o `precoInterno` existe apenas para organização dos corretores e é visível somente no admin — a rota pública usa um DTO com allowlist explícita ([lib/dto.ts](lib/dto.ts)) que jamais serializa esse campo. Toda conversão acontece via WhatsApp com mensagem pré-preenchida.

## Stack

| Camada | Tecnologia |
| --- | --- |
| Framework | Next.js 15.5 (App Router) + React 19 + TypeScript |
| Estilo | Tailwind CSS + Inter variável (300–600) |
| Banco | PostgreSQL (Neon) via Prisma |
| Fotos | Supabase Storage (bucket público `imoveis`) |
| Auth admin | JWT (jose) em cookie httpOnly `bz_admin`, 8h |
| Ícones | lucide-react |
| Aviso de lead | Resend (e-mail) |
| Rate limit | Upstash Redis |
| Medição (opcional) | GA4, Google Ads e Meta Pixel + Conversions API, só com consentimento |
| CI e rotinas | GitHub Actions: CI, monitor, backup e retenção |

## Rodando localmente

### 1. Criar o banco no Neon

1. Crie uma conta gratuita em [neon.tech](https://neon.tech)
2. Crie um projeto (ex.: `buganza`) e copie a **connection string** (algo como `postgresql://user:senha@ep-xxx.neon.tech/neondb?sslmode=require`)

> **Sem Postgres?** O [prisma/schema.prisma](prisma/schema.prisma) tem instruções comentadas para trocar para SQLite em dev.

### 2. Criar projeto e bucket no Supabase

1. Crie um projeto em [supabase.com](https://supabase.com)
2. Em **Storage**, crie um bucket chamado `imoveis` e marque-o como **público**
3. Em **Project Settings → API**, copie a `URL` e a `service_role key`

> Em desenvolvimento, se as variáveis do Supabase ficarem vazias, o upload cai automaticamente em `public/uploads` (com aviso no console). Esse fallback **não funciona na Vercel**.

### 3. Preencher as variáveis de ambiente

```bash
cp .env.example .env
```

| Variável | O que é |
| --- | --- |
| `DATABASE_URL` | Connection string do Neon |
| `AUTH_SECRET` | Segredo do JWT (`openssl rand -base64 32`) — obrigatório |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` | Credenciais do Supabase |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Login criado pelo seed |
| `WHATSAPP_NUMBER` | WhatsApp que recebe os contatos (confirme o número!) |

### 4. Criar tabelas e dados de exemplo

```bash
npm install
npm run db:migrate   # cria as tabelas (migrações de prisma/migrations)
npm run db:demo      # cria o admin + 3 imóveis de exemplo
```

> **Por que `db:demo` e não `db:seed`?** O `db:seed` cria **só o
> administrador** — é ele que roda em produção, e o catálogo de uma
> imobiliária de verdade tem que nascer vazio. Os três imóveis de
> exemplo são de desenvolvimento e ficam atrás do `db:demo`.

> **Atalho:** `npm run up` sobe o banco, espera ele ficar pronto, roda
> `db:push`/`db:seed` na primeira vez e abre o site — tudo em ordem, num
> comando só. `Ctrl+C` encerra banco e site juntos.

> **Sem Postgres nenhum?** `npm run db:local` sobe um Postgres portátil
> (binários em node_modules, dados em `.pgdata/`) na porta 5502 — o `.env`
> de exemplo já aponta para ele. Deixe rodando em um terminal separado.

(`npm run db:reset` zera o banco e recria os imóveis de exemplo.)

> **Mudou o `schema.prisma`?** Rode `npm run db:nova-migracao -- --name
> descricao-curta` e mande a pasta criada em `prisma/migrations` no mesmo
> commit. O CI falha se o schema mudar sem migração. O `db:push` continua
> valendo só para experimentar no banco local. Produção: ver
> [DEPLOY.md](DEPLOY.md#migrações-do-banco-prisma-migrate).

> **"Can't reach database server"?** O Postgres local caiu. Suba de novo
> com `npm run db:local`. Se ele reclamar que a porta 5502 está ocupada,
> sobrou um processo morto de uma sessão anterior — mate com
> `Get-Process postgres* | Stop-Process -Force` e tente outra vez.

### 5. Rodar

```bash
npm run dev
```

- Site: http://localhost:3000
- Admin: http://localhost:3000/painel-mis (login com `ADMIN_EMAIL`/`ADMIN_PASSWORD`)

## Qualidade

```bash
npm test       # testes unitários (Vitest) — 170 passando em 07/12/2026
npm run lint   # ESLint (next/core-web-vitals)
npx tsc --noEmit   # tipos
```

Os três rodam sozinhos a cada push e pull request, junto com o
`next build` (`.github/workflows/ci.yml`). Também há, em
`.github/workflows/`, o **backup semanal cifrado** do banco e a
**retenção mensal** da LGPD — os dois só rodam depois que os segredos
descritos no topo de cada arquivo forem cadastrados no GitHub.

Dois testes existem para travar regra de negócio, não comportamento de
código — são os que doem se quebrarem:

| teste | o que impede |
| --- | --- |
| `tests/dto.test.ts` | `precoInterno` vazar numa resposta pública |
| `tests/admin-guard.test.ts` | uma rota nova do painel nascer sem checagem de sessão |

## Segurança

O painel tem **duas camadas independentes**, e isso é proposital:

1. **[middleware.ts](middleware.ts)** — barra `/painel-mis` e `/api/admin` na
   borda, antes de chegar na rota.
2. **No próprio handler** — toda rota do painel começa com
   `barrarSemSessao()` ([lib/session.ts](lib/session.ts)), e toda página
   com `exigirSessao()`.

A segunda existe porque a primeira é frágil por natureza: ela vive num
`matcher` de string. Basta mover uma rota para fora de `/api/admin`,
editar o matcher sem perceber ou o framework mudar de comportamento, e a
proteção some **sem erro nenhum aparecer** — a rota simplesmente passa a
responder para qualquer um. O próprio Next já teve CVE de bypass de
middleware (CVE-2025-29927; a versão daqui está corrigida).

Verificado na prática: removendo o `middleware.ts` e reconstruindo, as 23
rotas do painel continuam devolvendo 401 e `/painel-mis` continua
redirecionando para o login.

Outras defesas: CSP e cabeçalhos de segurança em
[next.config.mjs](next.config.mjs); rate limit nos endpoints públicos que
escrevem no banco (leads, contato, chatbot, tracking); 2FA opcional
(TOTP), com aviso no painel enquanto estiver desligada; sessão em cookie
httpOnly assinado.

## LGPD, consentimento e medição

- **Contato no chat:** só é gravado com a caixa "Autorizo…" marcada; o
  `/api/leads` confere isso no servidor.
- **Cookies:** sem nenhuma tag configurada, o site não grava cookie de
  medição, não mostra banner, e a [política](app/privacidade/page.tsx) diz
  exatamente isso. Preenchendo as variáveis de medição do
  [.env.example](.env.example), entra o banner
  ([components/Medicao.tsx](components/Medicao.tsx)); nada carrega antes do
  "Aceitar", e a política passa a descrever Google e Meta sozinha.
- **Eventos:** clique no WhatsApp, lead, imóvel visto e busca. Os dois
  primeiros também saem do servidor para a Meta (Conversions API, mesmo
  `event_id` do Pixel), **sem nome nem telefone**.
- **Origem do lead:** a campanha que trouxe a pessoa
  ("chat · google / cpc / campanha") aparece no painel e no e-mail;
  `gclid`/`fbclid` só com consentimento.
- **Retenção:** [scripts/retencao.mjs](scripts/retencao.mjs) apaga o que
  passou dos prazos da política, todo mês, pelo GitHub Actions.

## Captação e conversão

- **`/anunciar`**: página para proprietários, com formulário de
  avaliação. A faixa de proprietários da home e o rodapé levam para lá.
- **"Me avise quando aparecer"** no catálogo e nas páginas por
  intenção: vira um lead com o perfil procurado.
- Chat, captação e aviso usam o mesmo envio
  ([lib/enviar-lead.ts](lib/enviar-lead.ts)), e o canal fica na origem do
  lead (`chat`, `anunciar`, `alerta`).
- **Placa com QR code**: no painel, cada imóvel tem "Baixar QR (PNG)",
  que aponta para `/p/MIS-0001?utm_source=placa`. O código nunca muda,
  então a placa impressa vale mesmo se o título do anúncio mudar.
- **Página do imóvel**: total mensal no aluguel (aluguel + condomínio +
  IPTU/12) e simulador de financiamento (Price, juros editáveis,
  marcado como simulação) — [lib/financiamento.ts](lib/financiamento.ts).
- Selo **"Novo"** nos 15 primeiros dias, pela data de cadastro.

## SEO

- Canonical em todas as páginas públicas; `buganza-imoveis.vercel.app`
  redireciona para o domínio oficial, e as prévias de branch saem com
  `noindex`.
- **Páginas por intenção** (`/comprar`, `/alugar`, `/comprar/casas`,
  `/alugar/bairro/campolim`…), definidas em [lib/seo.ts](lib/seo.ts): só
  existem com imóvel ativo e só pedem indexação com 2 ou mais.
- JSON-LD da imobiliária, de cada anúncio, de lista e de breadcrumb;
  sitemap com as fotos.

## Como o conteúdo chega ao visitante (cache)

As páginas públicas usam **ISR**: home e detalhe são servidas do cache e
regeneradas no máximo a cada 5 minutos — mas **toda mutação no admin**
(criar/editar/excluir imóvel, fotos, vídeo) invalida o cache na hora via
`revalidatePath` ([lib/revalidate.ts](lib/revalidate.ts)). O catálogo
`/imoveis` é dinâmico (filtros, busca `?q=` e ordenação via URL).

## Upload de fotos e vídeo

Em produção o upload vai **direto do navegador para o Supabase** com URL
assinada (rota `/api/admin/properties/[id]/uploads`) — o arquivo não passa
pela Vercel, então o limite de 4,5 MB de body não se aplica (essencial para
vídeos de até 50 MB). Sem Supabase configurado (dev), cai automaticamente
no upload via servidor para `public/uploads`.

## Operação (GitHub Actions)

| Workflow | Quando | O quê |
| --- | --- | --- |
| [ci.yml](.github/workflows/ci.yml) | cada push e PR | lint, tipos, testes, build e migrações num Postgres limpo |
| [monitor.yml](.github/workflows/monitor.yml) | a cada 15 min | `/api/health` (banco **e** uma foto) e o domínio sem www; abre e fecha uma issue `monitor` |
| [backup.yml](.github/workflows/backup.yml) | segundas | `pg_dump` cifrado (o repositório é público) **e** teste de restauração |
| [retencao.yml](.github/workflows/retencao.yml) | dia 1 | limpeza LGPD |

Backup e retenção só rodam depois de cadastrados os segredos descritos
no topo de cada arquivo. Para testar o aviso de lead sem passar pelo
chat: *painel → Minha conta → Mandar e-mail de teste*.

## Situação atual

No ar em <https://www.marceloimoveissorocaba.com.br> desde 13/09/2026,
com os 7 imóveis reais ativos. **O que falta para o lançamento oficial
(plataformas, pagamentos, legal e conteúdo) está em
[INFORMACOES-PENDENTES.md](INFORMACOES-PENDENTES.md)**; os custos de
cada plataforma, em [CUSTOS-PLATAFORMAS.txt](CUSTOS-PLATAFORMAS.txt).

> Em 07/12/2026 as fotos estavam fora do ar (projeto da Supabase
> pausado) e o endereço sem `www` sem certificado. Ver L.1 e L.2. Depois
> que o PR #2 entrar, o monitor abre uma issue enquanto isso durar.

## Deploy na Vercel

1. Suba o repositório para o GitHub e importe na [Vercel](https://vercel.com)
2. Em **Settings → Environment Variables**, cadastre todas as variáveis do `.env` (com os valores de produção)
3. Faça o deploy — o build roda `prisma generate` automaticamente via `postinstall`
4. Rode as migrações/seed apontando para o banco de produção (URL
   **direta** do Neon):
   ```bash
   DATABASE_URL="<url do Neon>" npm run db:migrate
   DATABASE_URL="<url do Neon>" ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run db:seed
   ```
   > O banco que já existe foi criado com `db:push`: antes do primeiro
   > `db:migrate` nele, marque a `0_init` como aplicada (DEPLOY.md).
   > Em produção use `db:seed`, nunca `db:demo`: o catálogo tem que
   > nascer vazio. Ver [CHECKLIST-DEPLOY.md](CHECKLIST-DEPLOY.md).

## Estrutura

```
app/
  page.tsx                 # Home — hero + destaques
  imoveis/                 # Catálogo com filtros (tipo/transação/cidade)
  imoveis/[slug]/          # Detalhe com galeria + CTA WhatsApp
  comprar/ alugar/         # Páginas por intenção (SEO), ver lib/seo.ts
  anunciar/                # Captação: proprietário pede avaliação
  p/[codigo]/              # Link curto e permanente (placa, anúncios): /p/MIS-0001
  painel-mis/              # Painel protegido (login, dashboard, CRUD)
  privacidade/ termos/     # Política de privacidade (LGPD) e Termos de Uso
  api/
    properties/            # PÚBLICA — só ATIVOS, via DTO (sem preço interno)
    contato/ leads/        # WhatsApp e "deixar contato" (+ Conversions API)
    health/                # Banco e fotos, para o monitor
    admin/                 # CRUD + auth (middleware E guarda no handler)
components/                # Hero, cena SVG, cards, galeria, chat, medição, admin
lib/                       # prisma, session, dto, seo, consentimento, storage…
prisma/                    # schema, migrações versionadas e seed
.github/workflows/         # CI, monitor, backup e retenção
middleware.ts              # 1ª camada: protege /painel-mis e /api/admin
tests/                     # Vitest — inclui as duas regras de negócio
scripts/                   # banco local, seed de demonstração, limpeza
```
