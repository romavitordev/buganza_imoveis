# O que falta para lançar o site oficialmente

Atualizado em **11/12/2026** com o que o PR #2 resolveu no código
(seção "Já resolvido" e "Depois do lançamento"). A conferência do site
no ar é de **07/12/2026**, conferindo o site no ar (não as anotações
antigas). Tudo marcado como **verificado** foi testado nesta data contra
`www.marceloimoveissorocaba.com.br`, a API pública e o DNS. O que não dá
para ver de fora (painel da Vercel, conta da Supabase, 2FA ativada…) está
marcado como **confirmar**: não sabemos, e o documento não finge saber.

Por que este arquivo existe: documento de pendência que ninguém atualiza
deixa de ser mapa e vira armadilha. A versão de setembro ainda dizia que
faltava criar a conta na Vercel e que o Santa Rosália estava pausado.
Nenhuma das duas coisas era verdade.

**Legenda:** 🔴 trava o lançamento · 🟠 resolver antes de divulgar ·
🟡 fica capenga · 🟢 melhoria

---

## Resumo

O site está **no ar desde 13/09/2026**, com os **7 imóveis ativos**,
a política de privacidade completa, o painel protegido e 191 testes
passando no CI. **Mas hoje dois problemas impedem chamar isso de lançamento:**

1. 🔴 **Nenhuma foto carrega.** O projeto da Supabase saiu do ar.
2. 🔴 **O endereço sem `www` dá erro de segurança.** O certificado
   nunca foi emitido para ele.

Os dois são de **plataforma e pagamento**, não de programação. Depois
deles vem o pagamento da Vercel (regra de uso comercial) e as pendências
legais (razão social e revisão da política).

| # | O quê | Bloqueia | Quem |
|---|---|---|---|
| L.1 | Restaurar as fotos (Supabase) | 🔴 | você |
| L.2 | Certificado do domínio sem `www` | 🔴 | você |
| L.3 | Assinar a Vercel Pro (uso comercial) | 🔴 | donos pagam, você configura |
| L.4 | Confirmar a razão social | 🟠 | donos |
| L.5 | Política de privacidade revisada por advogado | 🟠 | você |
| L.6 | Ativar a 2FA e testar o "deixar contato" | 🟠 | você |
| L.7 | Preço do Barracão e transação do Santa Rosália | 🟠 | donos |
| L.8 | Fichas incompletas (banheiros, vagas, área) | 🟡 | donos |

---

## 🔴 L.1 — As fotos estão fora do ar

**Verificado em 07/12/2026.** As 100 fotos apontam para
`gbpxlyrraslswfjyqftz.supabase.co`, e esse endereço **não existe mais no
DNS**. O otimizador de imagens da própria Vercel devolve
`DNS_HOSTNAME_NOT_FOUND`. Ou seja: o visitante vê o catálogo inteiro
com as imagens quebradas, inclusive a capa que aparece no WhatsApp.

É o risco que o `CUSTOS-PLATAFORMAS.txt` registrou em setembro: projeto
gratuito da Supabase é **pausado após uma semana de inatividade**. A
Supabase só é usada para guardar arquivos; o banco do site é o Neon.
Pelo jeito a inatividade foi contada pelo banco vazio dela, e não pelas
fotos sendo vistas.

**Como resolver, em ordem:**

1. Entre em <https://supabase.com/dashboard> com a conta dos donos e
   abra o projeto.
2. **Se aparecer "Paused" e o botão *Restore*:** restaure. As URLs
   voltam a ser as mesmas e **não é preciso subir nada de novo**. Confira
   uma página de imóvel em seguida.
   > ⏰ **Urgente:** a Supabase só deixa restaurar pelo painel durante um
   > prazo depois da pausa (hoje, 90 dias; confira na tela). Se a pausa
   > foi no fim de setembro, esse prazo vence **por volta do fim de
   > dezembro de 2026**.
3. **Se o projeto não existir mais**, recrie do zero:
   - novo projeto, bucket **público** `imoveis` (igual ao 1.3 do checklist);
   - atualize `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` na Vercel e
     no `.env` local, depois faça um novo deploy;
   - suba as fotos de novo com `npx tsx scripts/importar-fotos.ts --aplicar`.
     O importador troca as fotos de cada imóvel pelas da pasta, então as
     URLs velhas saem do banco sozinhas.
   > ⚠️ **Os originais não estão no Git** (o `.gitignore` exclui
   > `fotos/**/*.jpg`). Eles só existem no computador onde a importação
   > foi feita em setembro, ou no Drive dos donos. **Ache as pastas antes
   > de apagar qualquer coisa.**
4. **Para não acontecer de novo**, escolha um:
   - **Supabase Pro, US$ 25/mês (~R$ 140).** Projeto pago não é pausado.
     É a saída recomendada para um site comercial;
   - ou manter o plano gratuito e entrar no painel da Supabase pelo
     menos uma vez por semana. Funciona, mas depende de alguém lembrar, e
     foi exatamente isso que falhou.

---

## 🔴 L.2 — `marceloimoveissorocaba.com.br` (sem `www`) dá erro

**Verificado em 07/12/2026:**

| endereço | resultado |
|---|---|
| `https://www.marceloimoveissorocaba.com.br` | ✅ 200, certificado válido até 13/02/2027 (renova sozinho) |
| `http://marceloimoveissorocaba.com.br` | redireciona para o `https://` sem `www`… |
| `https://marceloimoveissorocaba.com.br` | ❌ **erro de certificado**: o servidor entrega o do `www` |

Em setembro o checklist tratava isso como "fila de emissão, questão de
minutos". **Três meses depois, não é fila.** Quem digitar o endereço sem
`www`, que é como quase todo mundo digita e como sai num cartão de
visita, vê a tela de "sua conexão não é particular".

O DNS está certo: o apex aponta para `76.76.21.21` e não há registro CAA
bloqueando emissão. O problema está do lado da Vercel.

**Como resolver:**

1. Vercel → projeto `buganza-imoveis` → *Settings → Domains*.
2. Veja o status de `marceloimoveissorocaba.com.br`. Se estiver com
   alerta, use *Refresh*. Se não resolver, **remova o apex e adicione de
   novo**, configurado como *Redirect to* `www.marceloimoveissorocaba.com.br`
   com **308**.
3. Confira em alguns minutos:
   ```bash
   curl -sI https://marceloimoveissorocaba.com.br | head -3
   ```
   Tem que voltar `308` com `location: https://www.marceloimoveissorocaba.com.br/`.

---

## 🔴 L.3 — Pagamentos: o que precisa ser pago para lançar

Detalhes e fontes em `CUSTOS-PLATAFORMAS.txt`. Cotação usada: US$ 1 = R$ 5,50.

| Plataforma | Plano hoje | O que pagar | Quando | Status |
|---|---|---|---|---|
| **Vercel** (hospedagem) | Hobby | **Pro, US$ 20/mês (~R$ 110)** | **antes de divulgar** | confirmar |
| **Supabase** (fotos) | Free, **fora do ar** | **Pro, US$ 25/mês (~R$ 140)** | **agora**, junto com o L.1 | pendente |
| **Registro.br** (domínio) | anual | R$ 40/ano | vence **29/07/2027** | pago até lá |
| **Neon** (banco) | Free | por uso, sem mensalidade mínima | quando passar de 100 CU-h/mês | grátis por ora |
| **Resend** (aviso de lead) | Free | — | só acima de 3.000 e-mails/mês | grátis |
| **Upstash** (rate limit) | Free | — | volume desprezível | grátis |

**Custo para lançar direito: ~R$ 250/mês + R$ 40/ano.**

- **Vercel Pro não é opcional.** O plano Hobby proíbe uso comercial com
  todas as letras, e um catálogo de imóveis à venda é uso comercial. O
  risco não é multa: é a conta ser pausada sem aviso útil. Ao assinar,
  confira que o projeto `buganza-imoveis` ficou **dentro do time Pro**,
  e não na conta pessoal.
- **Supabase Pro** deixou de ser "quando tiver movimento" e virou
  urgente: a pausa do plano grátis já derrubou as fotos uma vez (L.1).
- **Domínio:** a data certa de vencimento é **29/07/2027** (consulta
  RDAP do Registro.br). O `CUSTOS-PLATAFORMAS.txt` dizia setembro. Deixe
  renovação automática ou um lembrete no calendário: `.com.br` não
  renovado fica livre para qualquer um registrar.
- **Em nome de quem:** as contas foram criadas com o e-mail dos donos
  (`marceloimoveissorocaba@gmail.com`). O cartão cadastrado em cada uma
  deve ser o da empresa, para a cobrança não depender de quem
  desenvolveu o site.

---

## 🟠 Antes de divulgar — legal e conteúdo

| # | O que | Onde | Situação |
|---|---|---|---|
| L.4 | **Razão social** | `CONTROLADOR` em `lib/marca.ts` | No ar: ELODY MULTI SERVICE LTDA ME. Os donos disseram que está em processo de mudança. Precisa bater com o cartão CNPJ (`05.644.262/0001-02`), porque a LGPD (art. 9º) exige identificar o controlador. |
| L.5 | **Revisão da política e dos termos por advogado** | `/privacidade` e `/termos` | Confirmar. Os textos descrevem o que o sistema faz, mas não substituem leitura jurídica, principalmente das bases legais, da transferência internacional e, nos termos, do trecho sobre preço e disponibilidade (art. 30 do CDC). Com as tags de anúncio ligadas, a política passa a descrever Google e Meta sozinha. |
| L.6a | **Ativar a 2FA** | `/painel-mis` → *Minha conta* | Confirmar. O painel mostra um aviso amarelo enquanto estiver desligada. Leia antes a seção do `AUTH_SECRET` no DEPLOY.md. |
| L.6b | **Testar o "deixar contato"** | chat do site | Confirmar. O registro tem que aparecer em `/painel-mis/leads` **e** o e-mail tem que chegar. Teste clicando no WhatsApp de dentro do e-mail. Para testar só o e-mail, use *Minha conta → Mandar e-mail de teste*: ele explica por que falhou, se falhar. |

### L.7 — Dados de anúncio que só os donos têm

Lido da API pública em 07/12/2026: **os 7 imóveis estão ativos.**

| Imóvel | Problema |
|---|---|
| **MIS-0003, Barracão Vila Gabriel** | Locação, **sem valor de aluguel**: aparece "Sob consulta". Se for decisão, tudo bem; se for esquecimento, custa visitante. |
| **MIS-0004, Santa Rosália** | Ativo desde setembro, à venda por R$ 950.000. **Mas tem aluguel de R$ 4.800 cadastrado** com a transação marcada só como *Venda*, então o aluguel não aparece. Decidir: é *Venda e locação* ou o valor de aluguel sobrou? |

### 🟡 L.8 — Fichas incompletas (publicável, mas gera pergunta no WhatsApp)

| Campo | Quem está sem |
|---|---|
| banheiros | todos menos o Ibiti (0001) |
| vagas | Ibiti (0001), Barracão (0003), Aldeia da Mata (0006), Bosque São Bento (0007) |
| área construída | Santa Rosália (0004), Aldeia da Mata (0006) |

Tudo se preenche pelo painel, em *Imóveis → editar*.

---

## 🟢 Depois do lançamento

| O que | Por quê |
|---|---|
| **Google Search Console** e **Bing Webmaster** + enviar o `sitemap.xml` | Sem isso o Google demora a achar os imóveis. O sitemap agora inclui as páginas `/comprar` e `/alugar` e as fotos. |
| **Sentry** (grátis) ou outro alerta de erro | Erros do servidor ainda só aparecem no log da Vercel. (A queda do site já é avisada pelo monitor, abaixo.) |
| **Segredos do backup** no GitHub: `BACKUP_DATABASE_URL` e `BACKUP_PASSPHRASE` | O workflow semanal está pronto, cifra o arquivo e testa a restauração; sem os segredos ele só avisa e sai. |
| **Segredo da retenção** no GitHub: `RETENCAO_DATABASE_URL` | O workflow mensal está pronto; sem o segredo ele só avisa e sai. |
| **Marcar a migração `0_init` como aplicada no Neon** | Uma vez só, passo a passo no DEPLOY.md. Antes disso, nenhuma mudança de schema deve ir para produção. |
| **Tags de anúncio** (GA4, Google Ads, Meta Pixel, Conversions API) | Basta preencher as variáveis do `.env.example` na Vercel. O banner de consentimento liga sozinho. |
| **Guardar os originais das fotos** num lugar compartilhado | Hoje só estão num computador (ver L.1). |
| E-mail no domínio próprio (`contato@…`) e domínio verificado no Resend | Opcional para receber; **recomendado para enviar**: sem domínio verificado, o Resend só entrega ao e-mail dono da conta dele. Depois de verificar, preencher `LEAD_NOTIFY_FROM`. O domínio ainda não tem registro MX. |
| Favicon (`app/icon.svg`) a partir do logotipo oficial | Hoje é um desenho próprio, marinho e dourado. |
| Mais depoimentos e foto do casal no Quem Somos | `lib/depoimentos.ts` e `components/QuemSomos.tsx` |
| Ensinar o chatbot em `/painel-mis/suporte` | Conforme as perguntas reais chegarem. |

---

## Já resolvido. Não mexa achando que falta

| O que era | Como ficou |
|---|---|
| Conta na Vercel e deploy | Projeto `buganza-imoveis` no ar desde 13/09/2026 |
| Domínio | `marceloimoveissorocaba.com.br` registrado; `www` no ar com HTTPS |
| Neon, Supabase, Resend, Upstash | Contas criadas e as 11 variáveis cadastradas na Vercel |
| Admin com senha fraca | Senha forte definida, usuário criado no Neon |
| Catálogo de demonstração | Os 7 imóveis reais (`MIS-0001` a `MIS-0007`), todos ativos |
| Santa Rosália e Fit Campolim pausados | Ativos, com preço |
| Logotipo | Oficial no ar desde agosto (`public/logo.png` e `public/logo-escuro.png`) |
| Instagram e Facebook | `@marceloimoveissorocaba` e `marinabuganzacorretora` no rodapé |
| E-mail inventado | `marceloimoveissorocaba@gmail.com`, no site e como login do painel |
| CRECI | `118.400-F`, saindo de `lib/marca.ts` em todas as telas |
| WhatsApp | `15 99803-6636`, só no servidor (não aparece no HTML) |
| Razão social, CNPJ e endereço vazios (LGPD) | Preenchidos; falta só confirmar a razão social (L.4) |
| História, números e depoimentos inventados | Trocados pelos reais; "+400 imóveis" removido |
| Horário | Seg. a sáb., 9h às 19h |
| Segurança do painel | Verificado: `/painel-mis` redireciona para o login, `/api/admin/*` responde 401, CSP e HSTS presentes |
| Qualidade do código | 191 testes, lint, `tsc`, build e migrações passando no CI a cada push (11/12/2026) |
| Next.js 14 com falhas críticas | Next 15.5.29 e React 19; `npm audit` de produção zerado (10/12/2026) |
| Monitor de disponibilidade | `.github/workflows/monitor.yml`, a cada 15 min: banco, uma foto e o domínio sem www. Abre e fecha uma issue sozinho |
| Consentimento implícito no chat | Caixa obrigatória "Autorizo…", conferida também no servidor |
| Sem Termos de Uso | `/termos`, no rodapé e no sitemap |
| `buganza-imoveis.vercel.app` duplicando o site no Google | Redireciona para o domínio oficial; prévias de branch com noindex |
| `db push` sem histórico | Migrações em `prisma/migrations`, conferidas no CI |
