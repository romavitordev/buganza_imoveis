# Checklist para colocar o site no ar

Marque conforme for fazendo. A ordem importa: cada passo depende do
anterior. Os detalhes técnicos de cada item estão no **DEPLOY.md**.

> **Tempo estimado:** ~1h de trabalho + a espera do domínio (algumas horas)
> e da propagação de DNS (até 24h, normalmente muito menos).

---

## O que falta, em uma olhada

> **Atualizado em 11/12/2026** (PR #2: Next 15, SEO, medição,
> monitor, migrações). Conferência do site no ar: 07/12/2026. A lista
> completa, com o passo a passo e os pagamentos, está em
> **[INFORMACOES-PENDENTES.md](INFORMACOES-PENDENTES.md)**: é lá que a
> pendência mora. Aqui fica só o resumo.

**O código está pronto.** Nada na lista abaixo é programação. É
plataforma, pagamento, decisão e texto que só os donos podem escrever.

| bloqueia | o quê | quem |
| --- | --- | --- |
| 🔴 agora | **as fotos não carregam**: o projeto da Supabase saiu do ar (pausa do plano grátis) | você |
| 🔴 agora | **`https://` sem `www` dá erro de certificado**: três meses depois, não é mais fila de emissão | você |
| 🔴 lançar | **assinar a Vercel Pro** (o Hobby proíbe uso comercial) e a **Supabase Pro** | donos pagam |
| 🟠 legal | confirmar a razão social: está em processo de mudança (2.6) | donos |
| 🟠 legal | revisão da política de privacidade por advogado (2.7) | você |
| 🟠 legal | revisão dos **Termos de Uso** (`/termos`) junto com a política (2.7) | você |
| 🟠 depois | ativar a 2FA (4.5) e testar o "deixar contato" de ponta a ponta (4.2) | você |
| 🟠 depois | marcar a migração `0_init` como aplicada no Neon, uma vez (DEPLOY.md) | você |
| 🟠 anúncio | preço do **Barracão** e a transação do **Santa Rosália** | donos |
| 🟢 depois | Search Console e Sentry; segredos do GitHub para backup e retenção | você |

**Conteúdo: o site já tem o que precisa para existir.** Nome, CRECI,
CNPJ, WhatsApp, e-mail, Instagram, Facebook e logotipo são reais; os
depoimentos são de três clientes de verdade; os **7 imóveis estão
ativos**. Nada de inventado está no ar.

O site **está no ar** em <https://www.marceloimoveissorocaba.com.br>
desde 13/09/2026. O que separa isso de um lançamento oficial são as
três linhas vermelhas acima.

---

## Fase 0 — Decisões que só você pode tomar

Estas travam o resto. Resolva antes de mexer em plataforma.

- [x] **0.1 — Nome da imobiliária** ✅ confirmado
      **"Marcelo Imóveis Sorocaba"**, em `lib/marca.ts`. O domínio
      registrado pelos donos acompanha: `marceloimoveissorocaba.com.br`.

- [x] **0.2 — E-mail de verdade** ✅ feito
      Os donos criaram `marceloimoveissorocaba@gmail.com`, que já está no
      site (rodapé e política) e no `.env` como login do admin e destino
      dos avisos de lead.

      > Quando o domínio existir, dá para migrar para
      > `contato@seudominio.com.br` (Zoho Mail é grátis para 1 domínio).
      > Não é urgente: o Gmail funciona para tudo.

- [x] **0.3 — Domínio escolhido e registrado** ✅
      **`marceloimoveissorocaba.com.br`**, comprado pelos donos. Já
      resolve no DNS do Registro.br (`a.auto.dns.br` / `b.auto.dns.br`) e
      ainda não aponta para lugar nenhum — os registros entram no 3.8.

- [x] **0.4 — Senha do admin definida** ✅
      **Não use `admin123`** (é a do exemplo, está no repositório
      público). Gere uma forte agora e guarde no gerenciador de senhas do
      navegador ou num papel guardado:
      ```bash
      node -e "console.log(require('crypto').randomBytes(12).toString('base64url'))"
      ```
      > Não coloquei uma senha pronta aqui de propósito: senha em arquivo
      > de texto (ainda mais versionado no Git) nasce vazada. Gere a sua
      > e guarde num lugar seguro.

---

## Fase 1 — Contas nas plataformas

Todas têm plano gratuito. Use o e-mail da 0.2 em todas.

- [x] **1.1 — Registro.br** ✅ domínio registrado pelos donos
      A zona é hospedada no próprio Registro.br, então os registros do
      3.8 se cadastram lá mesmo, sem trocar servidores DNS.
- [x] **1.2 — Neon** ✅ (<https://neon.tech>) → banco Postgres · grátis
      Crie o projeto e copie **as DUAS connection strings** que ele
      mostra:

      | Variável | Qual copiar |
      |---|---|
      | `DATABASE_URL` | a **pooled** — tem `-pooler` no host |
      | `DIRECT_URL` | a **direta** — sem `-pooler` |

      > ⚠️ **Não use a direta nas duas.** Cada função da Vercel abre o
      > próprio pool de conexões; sem o PgBouncer na frente, alguns
      > acessos ao mesmo tempo estouram o limite do Neon e o site passa a
      > responder erro. Com você sozinho testando, a URL direta funciona
      > — é por isso que essa falha só aparece no dia em que o site tem
      > movimento. A direta é usada só pelo `db:push` e pelas migrações.
- [x] **1.3 — Supabase** ✅ (<https://supabase.com>) → fotos e vídeos · grátis
      Crie o projeto → **Storage** → bucket **público** chamado `imoveis`.
      Em *Project Settings → API*, copie a `URL` e a `service_role key`.
- [x] **1.4 — Resend** ✅ (<https://resend.com>) → aviso de lead · grátis
      Crie uma API key (`re_...`). O plano gratuito dá 3.000 e-mails por
      mês — muito além do volume de uma imobiliária local.

      **O que ele resolve:** quando alguém deixa contato pelo chat do
      site, chega um e-mail com **nome, WhatsApp clicável, qual imóvel a
      pessoa estava vendo e a mensagem**, mais um botão para abrir a
      caixa de leads. O WhatsApp vem como link: dá para responder do
      celular em um toque, sem digitar o número.

      > **Por que vale a pena:** sem ele, o contato é gravado do mesmo
      > jeito e fica em `/painel-mis/leads` — mas ninguém é avisado, e só é
      > visto quando alguém lembra de abrir o painel. Contato parado
      > alguns dias é cliente que já ligou para outra imobiliária.
- [x] **1.5 — Upstash** ✅ (<https://upstash.com>) → rate limit · grátis
      Crie um banco **Redis** e copie a **URL e o token REST**.
- [x] **1.6 — Vercel** ✅ projeto `buganza-imoveis` criado
      Entrou pela conta do GitHub, com o repositório conectado.
      > ⚠️ O plano Hobby é oficialmente **não-comercial**. Para uma
      > imobiliária, o correto é o **Pro (US$ 20/mês ≈ R$ 110)**. Dá para
      > começar no Hobby validando, mas saiba do risco.

---

## Fase 2 — Preparar o conteúdo (antes de qualquer um ver)

- [x] **2.1 — Catálogo real no lugar dos exemplos** ✅ feito
      Os imóveis de demonstração saíram e entraram os **7 reais**
      enviados pelos donos, com código `MIS-`. Estão escritos em
      `scripts/cadastrar-imoveis-reais.mjs`, que é o que vai popular
      produção no passo 3.5 — ninguém vai redigitar nada no painel.

      | | | |
      |---|---|---|
      | MIS-0001 | Casa Ibiti do Paço | ● ativo |
      | MIS-0002 | Apto Trix Home Horto | ● ativo |
      | MIS-0003 | Barracão Vila Gabriel | ● ativo |
      | MIS-0004 | Casa Santa Rosália | ⏸ pausado |
      | MIS-0005 | Apto Fit Campolim | ● ativo |
      | MIS-0006 | Casa Aldeia da Mata | ● ativo |
      | MIS-0007 | Casa Bosque São Bento | ● ativo |

      O Fit Campolim recebeu preço depois e foi ativado. Só o Santa
      Rosália segue pausado, sem transação e sem preço — invisível no
      site até os dados chegarem.

      Para zerar um catálogo (ele **pede confirmação** e mostra se o
      banco é local ou remoto antes de qualquer coisa):
      ```bash
      node scripts/limpar-catalogo.mjs            # só lista
      node scripts/limpar-catalogo.mjs --apagar   # apaga
      ```

- [x] **2.8 — Fotos dos imóveis** ✅ feito
      **100 fotos no ar**, distribuídas nos 7 imóveis, cada uma com a
      capa escolhida. Verificado no bucket: nenhuma quebrada.

      A ordem foi montada foto a foto — a primeira de cada imóvel é a
      capa, que aparece no card do catálogo e na prévia do link no
      WhatsApp. As pastas em `fotos/` continuam sendo a fonte da
      verdade; `fotos/LEIA-ME.md` tem o passo a passo para acrescentar
      ou trocar.
- [x] **2.2 — Textos institucionais** ✅ feito
      A história real dos donos (5 parágrafos) substituiu o texto de
      exemplo em `components/QuemSomos.tsx`. O "+400 imóveis negociados",
      que era projeção minha, foi removido a pedido deles.
- [x] **2.3 — Depoimentos reais** ✅ três no ar
      Os 7 inventados foram removidos e a seção agora **some sozinha**
      com a lista vazia — nada falso pode ir ao ar por descuido.

      Chegaram em 07/09/2026: Érica Acosta, Sandra Acosta e Amanda
      Carrijo. A seção voltou à home. Para acrescentar mais, basta
      editar `lib/depoimentos.ts` — nome, contexto e a fala, com
      autorização de quem falou.
- [ ] **2.4 — Conferir os endereços cadastrados**
      O endereço completo é **uso interno**: o site mostra só o bairro, e
      o mapa aponta a região (decisão dos donos). Confira que o **bairro**
      de cada imóvel está certo — é o que o visitante vê.

- [x] **2.5 — CRECI** ✅ confirmado
      É `118.400-F`, informado pelos donos, e vive em `lib/marca.ts`.

- [x] **2.6 — Dados da empresa na política (LGPD)** ✅ feito
      Razão social, CNPJ `05.644.262/0001-02` e a sede na Rua Alécio
      Bragatto estão em `lib/marca.ts` (`CONTROLADOR`). O aviso que o
      `npm run build` imprimia sumiu — sinal de que a página está
      completa aos olhos da LGPD.

      > ⚠️ **Confirmar antes de publicar:** os donos informaram que a
      > razão social ELODY MULTI SERVICE LTDA ME está **em processo de
      > mudança**. Ela precisa bater com a do CNPJ ao lado.

      > **Encarregado (DPO) não é obrigatório no seu caso.** A Resolução
      > ANPD nº 2/2022 dispensa o "agente de tratamento de pequeno porte"
      > de nomear um; basta ter um canal de atendimento ao titular, que é
      > o e-mail já publicado na página. O campo existe em `CONTROLADOR`
      > para o dia em que houver alguém designado, e pode ficar vazio.

- [ ] **2.7 — Mandar a política de privacidade para um advogado**
      O texto em `/privacidade` foi escrito a partir do que o sistema de
      fato faz, cobrindo bases legais, prazos, transferência
      internacional e os nove direitos do titular. **Isso não substitui
      revisão jurídica** — peça a leitura de um advogado, principalmente
      das bases legais e do trecho de transferência internacional.

---

## Fase 3 — Deploy

- [x] **3.1 — Repositório importado** ✅
      *Add New → Project* → `romavitordev/buganza_imoveis`. Ainda **não**
      clique em Deploy: cadastre as variáveis primeiro.

- [x] **3.2 — Variáveis cadastradas** ✅ as 11, em *Production and Preview*
      Em *Settings → Environment Variables*:

      | Variável | De onde vem |
      |---|---|
      | `DATABASE_URL` | Neon (1.2) — a **pooled**, com `-pooler` |
      | `DIRECT_URL` | Neon (1.2) — a **direta**, sem `-pooler` |
      | `AUTH_SECRET` | gere: `openssl rand -base64 32` |
      | `SUPABASE_URL` | Supabase (1.3) |
      | `SUPABASE_SERVICE_ROLE_KEY` | Supabase (1.3) — **secreta** |
      | `WHATSAPP_NUMBER` | `5515998036636` (só dígitos) |
      | `ADMIN_EMAIL` / `ADMIN_PASSWORD` | só na hora do seed (3.4), não precisa ficar salvo |
      | `NEXT_PUBLIC_SITE_URL` | `https://www.seudominio.com.br` |
      | `RESEND_API_KEY` | Resend (1.4) — a chave `re_...` |
      | `LEAD_NOTIFY_EMAIL` | quem recebe o aviso: o e-mail da 0.2 |
      | `UPSTASH_REDIS_REST_URL` | Upstash (1.5) |
      | `UPSTASH_REDIS_REST_TOKEN` | Upstash (1.5) |

- [x] **3.3 — Tabelas criadas no Neon** ✅
      Do seu computador, apontando para o Neon:
      ```bash
      DATABASE_URL="<url do Neon>" npm run db:push
      ```
      > Feito assim em setembro. Desde dezembro/2026 o caminho é
      > `npm run db:migrate`; o banco atual precisa, uma vez, marcar a
      > `0_init` como aplicada (DEPLOY.md, "Migrações do banco").
      > **Obrigatório.** O banco novo não tem as tabelas do chat
      > (`ChatPergunta`, `ChatConhecimento`) nem os campos da 2FA.

- [x] **3.4 — Usuário admin criado** ✅ (com a senha da 0.4)
      ```bash
      DATABASE_URL="<url do Neon>" ADMIN_EMAIL="<seu e-mail>" ADMIN_PASSWORD="<sua senha forte>" npm run db:seed
      ```
      > O `db:seed` cria **só o administrador**. Os imóveis vêm no passo
      > seguinte. O `npm run db:demo`, que cria exemplos inventados, é
      > comando de desenvolvimento e **não deve ser rodado aqui**.

- [x] **3.5 — Os 7 imóveis no banco de produção** ✅
      Eles já estão escritos em código, então não precisam ser digitados
      de novo no painel:
      ```bash
      DATABASE_URL="<url do Neon>" node scripts/cadastrar-imoveis-reais.mjs --aplicar --forcar-remoto
      ```
      > **`--forcar-remoto` é obrigatório de propósito.** O script APAGA
      > o catálogo antes de recriar — o que é o certo num banco vazio e
      > destrutivo em qualquer outro. Rode este comando **uma vez**, no
      > banco recém-criado. Depois disso, imóvel se cadastra e edita pelo
      > painel; se rodar de novo, perde o que foi feito por lá, fotos
      > incluídas.
      >
      > Sem o `--forcar-remoto`, ele se recusa a rodar e explica.
      >
      > Foram 5 imóveis ATIVOS e 2 PAUSADOS (Santa Rosália e Fit Campolim,
      > sem transação e sem preço). Os dois receberam preço depois e
      > **hoje os 7 estão ativos** (conferido na API em 07/12/2026).

- [x] **3.6 — Deploy** ✅ no ar em <https://buganza-imoveis.vercel.app>
      O projeto foi criado sem disparar build (a Vercel só cria o deploy
      de produção a partir de um push no `main`). Se um dia a tela
      disser "No Production Deployment", é isso: falta um push, não há
      o que consertar.

- [x] **3.7 — Fotos no Supabase** ✅ feito
      As 100 subiram por `scripts/importar-fotos.ts`, que usa o MESMO
      `lib/storage.ts` do painel — não há uma segunda implementação de
      upload. Para acrescentar ou trocar depois, tanto faz: o script
      (que preserva a ordem das pastas) ou o painel, que comprime cada
      foto no navegador antes de enviar.
      > Foto acima de 5 MB o script recusa e diz qual é — essa vai pelo
      > painel, que reduz para 1920px sozinho.
      >
      > A **primeira foto** de cada imóvel é a capa: é ela que aparece no
      > card e na prévia do link no WhatsApp.
      >
      > Antes de enviar, confira o que a foto mostra: telefone em placa,
      > número da casa na fachada, placa de carro. O site publica
      > exatamente o que sobe.

- [x] **3.8 — Domínio no ar** ✅ <https://www.marceloimoveissorocaba.com.br>
      Responde 200 com certificado válido; `http://` redireciona para
      `https://`; sitemap e robots saem com o endereço próprio.

      > ⚠️ **Apex (sem `www`) ainda com erro em 07/12/2026.** Ele resolve
      > para `76.76.21.21`, mas o servidor entrega o certificado do `www`
      > e o navegador recusa. Em setembro isso parecia fila de emissão;
      > três meses depois não é. Não há CAA bloqueando: o problema está
      > no domínio dentro da Vercel. Passo a passo no L.2 do
      > INFORMACOES-PENDENTES.md.
      >
      > A publicação da zona no Registro.br demorou horas, não minutos:
      > os registros ficaram salvos no painel e ausentes da zona esse
      > tempo todo. Se acontecer de novo num domínio recém-registrado,
      > é esperar a janela de transição, não refazer o cadastro.
      Na Vercel estão os dois: `www` como **Production** e o apex
      redirecionando para ele com **308 permanente** (permanente, e não
      307, para o Google consolidar tudo num endereço só).

      No Registro.br, em *Configurar endereçamento → MODO AVANÇADO*:

      | TIPO | NOME | DADOS |
      |---|---|---|
      | CNAME | `www` | `0e648435c4cb5816.vercel-dns-017.com` |
      | A | *(vazio = raiz)* | `76.76.21.21` |

      > **São dois registros, não dois domínios.** Para o DNS, o nome
      > puro e o `www` são nomes diferentes e cada um precisa da sua
      > linha. O visitante continua vendo um endereço só.
      >
      > O CNAME é **único por projeto** — o valor acima vale para este
      > projeto da Vercel e mais nenhum. Se o projeto for recriado, o
      > valor muda.
      >
      > O editor do Registro.br **não aceita `@`**: o apex se escreve
      > deixando o campo Nome vazio.
      >
      > Quando a zona publicar, a Vercel troca sozinha o "Invalid
      > Configuration" por "Valid" e emite o certificado. Não precisa
      > clicar em *Refresh*.

---

## Fase 4 — Verificação (não pule)

- [x] **4.1 — Site no ar** ✅ home, catálogo e página de imóvel em 200.
      Em 13/09 eram 6 ativos; desde que o Santa Rosália recebeu preço,
      **os 7 aparecem** (conferido na API pública em 07/12/2026).
      > ⚠️ Em 07/12/2026 as **fotos não carregam**: o endereço da
      > Supabase sumiu do DNS. Ver o L.1 do INFORMACOES-PENDENTES.md.
- [ ] **4.2 — Testar o "deixar contato" do chat** → abra o chat no site,
      escolha deixar contato e envie. Duas coisas têm que acontecer: o
      registro aparecer em `/painel-mis/leads` **e** chegar o e-mail de aviso.
      > Se o registro aparecer e o e-mail não, o problema está só nas
      > variáveis do Resend — o contato não se perdeu. Confira
      > `RESEND_API_KEY` e `LEAD_NOTIFY_EMAIL` na Vercel.
      >
      > Teste **clicando no link do WhatsApp dentro do e-mail**: é assim
      > que vocês vão responder no dia a dia.
      >
      > Para testar só o e-mail: *Minha conta → Aviso de lead por e-mail →
      > Mandar e-mail de teste*. O painel diz por que falhou, se falhar
      > (domínio não verificado no Resend, chave inválida, cota).
- [x] **4.3 — WhatsApp** ✅ `/api/contato` redireciona para
      `wa.me/5515998036636`, e o número **não aparece** no HTML —
      prova de que o server-only está funcionando como projetado.
- [x] **4.4 — Painel protegido** ✅ `/painel-mis` devolve 307 para o
      login e `/api/admin/properties` devolve 401, deslogado.
      Cabeçalhos conferidos na resposta: CSP, HSTS, X-Frame-Options
      e X-Content-Type-Options.
- [ ] **4.5 — Ativar a 2FA** em *Minha conta* (escaneie o QR). O painel
      mostra um aviso amarelo até ela ser ativada.
      > Leia antes a seção do `AUTH_SECRET` no DEPLOY.md — trocá-lo
      > depois **derruba a 2FA**.
- [ ] **4.6 — Conferir os 7 imóveis**: preço, bairro e área de cada um,
      e se as fotos ficaram na ordem certa (depois que voltarem, ver o L.1).
      Os 7 estão ativos. Pendentes: o Barracão sem valor de aluguel e o
      Santa Rosália com aluguel cadastrado mas transação só *Venda*.
- [ ] **4.7 — Testar no celular** (a maior parte do tráfego vem de lá).

---

## Fase 5 — Marca: nome e logotipo

**Feito:** a marca já é **Marcelo Imóveis**, com a paleta marinho
(`#14264A`) + dourado (`#C6A052`) do logotipo.

O nome está **centralizado**: edite **`lib/marca.ts`** e o site inteiro
acompanha — títulos das abas, rodapé, chat, remetente do e-mail, emissor
do QR da 2FA, dados estruturados do Google.

```ts
const nome = "Marcelo Imóveis";      // ← nome completo
const nomeCurto = "Marcelo Imóveis"; // ← forma curta, usada em frases
```

No mesmo arquivo estão também `creci`, `cidade`, `regiao`, `email` e
`instagram`. As cores ficam em `CORES`, no mesmo arquivo, e no
`tailwind.config.ts` (onde `black` foi trocado pelo marinho — é o que
recolore o site inteiro de uma vez).

### O arquivo do logotipo

- [x] **Logotipo oficial no ar** ✅ desde agosto/2026
      `public/logo.png` (tema claro) e `public/logo-escuro.png` (tema
      escuro), lidos por `ARQUIVO_LOGO` e `ARQUIVO_LOGO_ESCURO` no topo
      de `components/SiteNav.tsx`. Trocar o logotipo é substituir o
      arquivo. Se um dia vier em SVG, é só apontar essas constantes para
      ele: fica nítido em qualquer tela.

**Ainda precisa mexer à mão em:**
- [ ] `app/icon.svg` — o favicon (desenho próprio, marinho + dourado)
- [x] `components/QuemSomos.tsx` — a história real dos donos, feita no 2.2
- [x] `lib/depoimentos.ts` — três depoimentos reais no ar desde o 2.3.
      Com a lista vazia a seção some sozinha da home; para acrescentar
      outros, é editar o arquivo (nome, contexto e texto), sempre com
      autorização de quem falou.
- [x] **Os números do Quem Somos** ✅ resolvido
      Sobraram **+15 anos de mercado** e **100% acompanhamento pessoal**,
      os dois vindos dos donos. O "+400 imóveis negociados" era projeção
      minha e saiu a pedido deles — prova social inventada é o tipo de
      número que o cliente cobra depois.
- [ ] Nome dos repositórios no GitHub (opcional, é cosmético)

---

## Depois que estiver no ar

- [ ] **Pagar as plataformas**: Vercel Pro e Supabase Pro. Valores e
      motivos no L.3 do INFORMACOES-PENDENTES.md. O domínio vence em
      **29/07/2027**.
- [ ] Cadastrar o site no **Google Search Console** e no **Bing Webmaster**
      e enviar o `sitemap.xml`. Verificação pelo DNS no Registro.br, ou
      pela variável `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`
- [ ] Ensinar o chatbot em `/painel-mis/suporte` conforme as perguntas chegam
- [ ] Monitoramento de erro (**Sentry**, plano grátis) — hoje, se quebrar
      de madrugada, você só descobre pelo cliente reclamando
- [x] Monitor de disponibilidade ✅ `.github/workflows/monitor.yml`, a
      cada 15 min: `/api/health` (banco **e** uma foto) e o domínio sem
      www. Abre uma issue com rótulo `monitor` quando cai e fecha quando
      volta. Um UptimeRobot na mesma rota soma alerta por SMS, se quiser.
- [ ] Backup do banco: o workflow semanal está pronto
      (`.github/workflows/backup.yml`), **cifrado** porque o repositório
      é público, e testa a restauração a cada execução. Falta cadastrar
      os segredos `BACKUP_DATABASE_URL` e `BACKUP_PASSPHRASE` no GitHub
      (guarde a senha também fora dele).
- [ ] **Limpeza de retenção (LGPD)**: o workflow mensal está pronto
      (`.github/workflows/retencao.yml`). Falta o segredo
      `RETENCAO_DATABASE_URL` no GitHub. Para rodar à mão:
      ```bash
      npm run db:retencao            # só mostra o que apagaria
      node scripts/retencao.mjs --aplicar
      ```
      Apaga o que passou dos prazos declarados na política: audiência e
      perguntas com mais de 12 meses, contatos com mais de 24. **Prazo
      escrito na política sem nada que o cumpra é promessa falsa** — e um
      banco que só cresce descumpre a política do próprio site.
      Com o segredo cadastrado, roda sozinho todo dia 1.

---

## O que já está resolvido (para não refazer)

- Catálogo nasce vazio; imóveis de demonstração só com `npm run db:demo`
- `precoInterno` e endereço exato nunca saem em resposta pública
      (allowlist em `lib/dto.ts`, com teste)
- Painel com duas camadas de proteção: middleware **e** checagem em cada
      rota (testado com o middleware desligado)
- CSP e cabeçalhos de segurança, rate limit nos endpoints que escrevem
- 2FA opcional (TOTP) no login do admin, com aviso no painel enquanto
      estiver desligada
- Next 15.5.29 e React 19 (sai do Next 14, que tinha falhas críticas
      sem correção); `npm audit` de produção zerado em 10/12/2026
- Consentimento explícito (caixa obrigatória) no "deixar contato"
- Medição só com consentimento: banner, GA4, Google Ads e Meta ligam
      pelas variáveis do `.env.example`; sem elas, nada carrega
- Migrações versionadas (`prisma/migrations`), conferidas no CI
- CI no GitHub a cada push: lint, tipos, testes, build e migrações
- Acessibilidade: sem imagem sem `alt`, sem campo sem rótulo, sem salto
      de título, contraste conferido nos dois temas
- 191 testes, lint, `tsc` e build passando no CI (conferido em 11/12/2026)
