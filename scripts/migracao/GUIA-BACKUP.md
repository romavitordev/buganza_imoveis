# Antes do Lightsail — backup e download de tudo (custo zero)

Objetivo: ter no seu computador uma cópia completa e conferida do site
(banco, fotos, vídeos e configurações) ANTES de pagar qualquer servidor.
Nada aqui altera a produção: todos os passos só leem.

Tudo é salvo em `..\backup-marcelo-imoveis`, uma pasta AO LADO do
repositório, e não dentro dele: o repositório é público e o backup tem
nome e WhatsApp de clientes.

---

## 0. URGENTE — as fotos ainda existem?

O `INFORMACOES-PENDENTES.md` (item L.1, de 07/12/2026) diz que o
projeto da Supabase com as fotos saiu do ar, e que o prazo para
restaurar pelo painel vence por volta do fim de dezembro.

1. Entre em <https://supabase.com/dashboard> com a conta dos donos.
2. Se o projeto aparecer como **Paused**, clique em **Restore**. É de graça.
   As URLs voltam iguais e o site volta a mostrar as fotos.
3. Se o projeto não existir mais: procure as fotos originais (computador
   da importação de setembro ou Drive dos donos) e copie para as pastas
   `fotos/MIS-000X-...` do repositório. Elas não estão no Git.

Sem um dos dois, não há fotos para migrar. Faça isto primeiro.

## 1. Copiar as variáveis de produção da Vercel

Na pasta do repositório (PowerShell):

```powershell
npx vercel login
npx vercel link            # escolha o projeto buganza-imoveis
npx vercel env pull .env.producao.local --environment=production
```

- O nome `.env.producao.local` já é ignorado pelo Git (regra `.env*.local`).
  Não use outro nome.
- Variável marcada como **Sensitive** na Vercel chega vazia. Se
  `DATABASE_URL`, `DIRECT_URL`, `SUPABASE_URL` ou `SUPABASE_SERVICE_ROLE_KEY`
  vierem vazias, copie os valores do painel do Neon e da Supabase e
  cole no arquivo.
- Guarde uma cópia desse arquivo junto com o backup. É a lista completa
  do que o servidor novo vai precisar (o AUTH_SECRET principalmente: se
  mudar, todo mundo é deslogado e a 2FA continua valendo).

## 2. Backup do banco (Neon)

Precisa do Docker Desktop instalado (grátis). Use a URL **direta** do
Neon (a sem `-pooler`), que está em `DIRECT_URL`.

```powershell
New-Item -ItemType Directory -Force ..\backup-marcelo-imoveis | Out-Null
$pasta = (Resolve-Path ..\backup-marcelo-imoveis).Path
$data = Get-Date -Format yyyy-MM-dd
$url = "cole aqui a DIRECT_URL"
docker run --rm -v "${pasta}:/backup" postgres:17 `
  pg_dump --format=custom --no-owner --no-privileges --file=/backup/neon-$data.dump $url
```

Se aparecer `server version mismatch`, troque `postgres:17` por
`postgres:18` aqui e no teste abaixo.

**Testar a restauração** (backup que nunca foi restaurado não é backup):

```powershell
docker run -d --name teste-restauracao -e POSTGRES_PASSWORD=teste postgres:17
Start-Sleep 8
docker cp "$pasta\neon-$data.dump" teste-restauracao:/tmp/neon.dump
docker exec teste-restauracao createdb -U postgres r
docker exec teste-restauracao pg_restore -U postgres -d r --no-owner --no-privileges /tmp/neon.dump
@'
SELECT (SELECT count(*) FROM "Property") AS imoveis,
       (SELECT count(*) FROM "PropertyPhoto") AS fotos,
       (SELECT count(*) FROM "Lead") AS leads;
'@ | docker exec -i teste-restauracao psql -U postgres -d r
docker rm -f teste-restauracao
```

Os números têm que bater com o inventário do passo 3.

> Sem Docker: dá para rodar o workflow **Backup do banco** em
> GitHub → Actions → Run workflow, se os segredos `BACKUP_DATABASE_URL`
> e `BACKUP_PASSPHRASE` estiverem configurados. Ele já testa a
> restauração; baixe o arquivo `.gpg` em Artifacts e guarde junto com a
> senha.

## 3. Inventário

Copie a pasta `migracao` para `scripts\migracao` no repositório e rode:

```powershell
node --env-file=.env.producao.local scripts/migracao/inventario.mjs
```

Confira na primeira linha que o banco é o do Neon (`neon.tech`), não o
local. Gera `inventario-AAAA-MM-DD.json` com a contagem de cada tabela,
fotos por imóvel e por endereço.

## 4. Baixar fotos e vídeos

```powershell
node --env-file=.env.producao.local scripts/migracao/baixar-midia.mjs
```

- Baixa tudo o que o banco aponta, com o mesmo caminho da chave
  (`midia\properties\<id>\...`), que é o que vai para o S3 depois.
- Com a chave da Supabase no arquivo, também lista o bucket e guarda o
  que estiver lá sem uso.
- Gera `manifesto-midia.json` com tamanho e SHA-256 de cada arquivo.
- Pode rodar de novo: pula o que já baixou certo.
- Se disser que o endereço não existe no DNS, volte ao passo 0.

## 5. Anotar o DNS atual (Registro.br)

Em registro.br → domínio → **DNS** → **Editar zona**, tire um print ou
copie todos os registros para `dns-registro-br.txt` na pasta do backup.
Estão ali os registros da Vercel, do Resend (SPF/DKIM) e de verificação
do Google. Na Fase 7 só os da Vercel mudam.

## 6. Guardar em dois lugares

A pasta `backup-marcelo-imoveis` inteira vai para:

1. um HD externo ou pendrive;
2. o Google Drive dos donos (pasta privada).

O disco E: já falhou uma vez; uma cópia só não basta.

---

### O que não precisa de backup

- **Upstash:** só guarda contadores de tentativas que expiram sozinhos.
- **Resend:** continua igual; nada muda.
- **Código:** está no GitHub.
