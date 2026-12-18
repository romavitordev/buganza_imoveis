# Deploy na AWS (Lightsail + S3) — Marcelo Imóveis

Guia do servidor próprio que substitui Vercel, Neon, Supabase Storage e
Upstash. O DEPLOY.md continua valendo para a Vercel até a virada.

**Nada aqui muda o site que está no ar.** O código novo funciona dos dois
jeitos: sem as variáveis `S3_*` e `REDIS_URL`, ele continua usando
Supabase e Upstash como hoje.

Resumo do servidor:

| Peça | Onde |
| --- | --- |
| Site (Next.js, 1 instância) | serviço `marcelo-imoveis` (systemd), porta 3000 só local |
| Banco | PostgreSQL 17 local |
| Limite de tentativas | Redis local (`REDIS_URL`) |
| Fotos e vídeos | bucket S3 na região do servidor, hoje Ohio (`us-east-2`) (`S3_*`) |
| HTTPS | Nginx + Let's Encrypt (certbot) |
| E-mail | Resend, como hoje |
| Backup do banco | cron diário no servidor (substitui `backup.yml`) |
| Retenção LGPD | cron semanal no servidor (substitui `retencao.yml`) |
| Deploy | Actions → "Deploy AWS" (manual), que roda `deploy/deploy.sh` |

Arquivos em `deploy/`:

- `configurar-servidor.sh`: prepara o Ubuntu (usuário, firewall, swap, Node 22).
- `marcelo-imoveis.service` (em `systemd/`): o serviço do site.
- `marcelo-imoveis.conf` (em `nginx/`): o Nginx, com o IP real e o limite de 60 MB.
- `deploy.sh` e `deploy-ssh.sh`: publicam um commit com volta automática se falhar.
- `backup-banco.sh` e `cron/marcelo-imoveis`: backup e retenção.

---

## 1. Bucket S3 das fotos

Use a **mesma região do servidor**. O servidor do Marcelo Imóveis ficou
em **Ohio (`us-east-2`)**, então os dois buckets e os endereços abaixo
usam `us-east-2`. Com o site, as fotos e o backup na mesma região, não há
cobrança de tráfego entre regiões.

0. Antes de tudo: S3 → **Block Public Access settings for this account**.
   Se as quatro opções estiverem marcadas no nível da conta, a política
   pública do passo 4 é recusada. Desmarque ali só as duas de "bucket
   policies", como no passo 3. Se a conta ainda estiver em verificação,
   a AWS pode recusar a política mesmo assim: espere a verificação terminar.
1. Console da AWS → região **US East (Ohio) – us-east-2** → S3 → Create bucket.
   Nome sugerido: `marcelo-imoveis-fotos`.
2. **Object Ownership**: ACLs disabled.
3. **Block Public Access**: desmarque só "Block public access … through
   new public bucket policies" e "… any public bucket policies". As duas
   de ACL continuam marcadas.
4. **Bucket policy** (leitura pública só da pasta `properties/`):

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [{
       "Sid": "FotosPublicas",
       "Effect": "Allow",
       "Principal": "*",
       "Action": "s3:GetObject",
       "Resource": "arn:aws:s3:::marcelo-imoveis-fotos/properties/*"
     }]
   }
   ```

5. **CORS** (o painel envia a foto direto do navegador para o S3):

   ```json
   [{
     "AllowedOrigins": ["https://www.marceloimoveissorocaba.com.br"],
     "AllowedMethods": ["PUT"],
     "AllowedHeaders": ["content-type"],
     "MaxAgeSeconds": 3000
   }]
   ```

   Enquanto testar pelo endereço provisório, acrescente esse endereço
   (com https) em `AllowedOrigins`.

6. **Usuário IAM** só para o site (IAM → Users → Create user, sem acesso
   ao console), com esta política inline. Depois crie uma *access key* do
   tipo "Application running outside AWS":

   ```json
   {
     "Version": "2012-10-17",
     "Statement": [{
       "Effect": "Allow",
       "Action": ["s3:PutObject", "s3:DeleteObject", "s3:GetObject"],
       "Resource": "arn:aws:s3:::marcelo-imoveis-fotos/properties/*"
     }, {
       "Effect": "Allow",
       "Action": "s3:ListBucket",
       "Resource": "arn:aws:s3:::marcelo-imoveis-fotos"
     }]
   }
   ```

7. **Bucket de backup do banco**, privado: Create bucket na mesma região
   (`us-east-2`), nome `marcelo-imoveis-backups`, com Block Public Access
   **todo marcado** e sem política de bucket. Acrescente ao usuário IAM:

   ```json
   {
     "Effect": "Allow",
     "Action": "s3:PutObject",
     "Resource": "arn:aws:s3:::marcelo-imoveis-backups/banco/*"
   }
   ```

   (é um terceiro item da lista `Statement` da política do passo 6). Com
   isso o site não consegue ler nem apagar backups, só gravar novos.
   Opcional: em Management → Lifecycle rules, apague `banco/` com mais de
   90 dias, para o custo não crescer.

`S3_PUBLIC_URL` fica `https://marcelo-imoveis-fotos.s3.us-east-2.amazonaws.com`.

Para conferir sem o console, do seu computador ou do servidor, com a
chave do usuário IAM:

```bash
echo ok > teste.txt
aws s3 cp teste.txt s3://marcelo-imoveis-fotos/properties/teste.txt --region us-east-2
curl -sI https://marcelo-imoveis-fotos.s3.us-east-2.amazonaws.com/properties/teste.txt | head -1   # → 200
aws s3 rm s3://marcelo-imoveis-fotos/properties/teste.txt --region us-east-2
aws s3 cp teste.txt s3://marcelo-imoveis-backups/banco/teste.txt --region us-east-2   # → ok
aws s3 ls s3://marcelo-imoveis-backups/banco/ --region us-east-2                      # → AccessDenied (esperado)
```

O teste do backup deixa um `banco/teste.txt` que o usuário do site não
consegue apagar. Apague pelo console, logado com a sua conta.

## 2. Servidor

Crie a instância como no guia da Fase 2 (Ubuntu 24.04, IP fixo, firewall
22/80/443; o Marcelo Imóveis ficou em Ohio) e rode `deploy/configurar-servidor.sh`.
Depois, logado com o seu usuário:

```bash
# PostgreSQL 17 (repositório oficial), Redis, Nginx, certbot
sudo apt install -y postgresql-common
sudo /usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y
sudo apt install -y postgresql-17 redis-server nginx certbot python3-certbot-nginx git
# O Ubuntu 24.04 não traz mais o awscli pelo apt; ele vem pelo snap:
sudo snap install aws-cli --classic

# Redis só local (já é o padrão do Ubuntu) e com senha não é preciso:
redis-cli ping        # → PONG

# Banco e usuário do site
SENHA="$(openssl rand -hex 24)"; echo "$SENHA"   # guarde
sudo -u postgres psql -c "CREATE ROLE imoveis LOGIN PASSWORD '$SENHA';"
sudo -u postgres createdb -O imoveis imoveis

# Pastas do site
sudo install -d -o app -g app -m 750 /srv/marcelo-imoveis/{releases,shared,logs,backups}
```

`/srv/marcelo-imoveis/shared/.env` (dono `app`, modo 600), a partir do
`.env.example`:

```
DATABASE_URL="postgresql://imoveis:SENHA@127.0.0.1:5432/imoveis"
DIRECT_URL="postgresql://imoveis:SENHA@127.0.0.1:5432/imoveis"
REDIS_URL="redis://127.0.0.1:6379"
S3_BUCKET="marcelo-imoveis-fotos"
S3_REGION="us-east-2"
S3_PUBLIC_URL="https://marcelo-imoveis-fotos.s3.us-east-2.amazonaws.com"
AWS_ACCESS_KEY_ID="..."
AWS_SECRET_ACCESS_KEY="..."
BACKUP_S3_BUCKET="marcelo-imoveis-backups"
# + AUTH_SECRET, WHATSAPP_NUMBER, NEXT_PUBLIC_SITE_URL, RESEND_*, etc.
#   copiados da Vercel (vercel env pull)
```

> Só preencha `S3_*` depois de copiar as fotos (seção 5). Sem elas o
> site usa o Supabase, como hoje.

Serviço, Nginx, scripts e cron:

```bash
cd ~ && git clone https://github.com/romavitordev/buganza_imoveis.git && cd buganza_imoveis
sudo install -m 755 deploy/deploy.sh      /usr/local/sbin/marcelo-imoveis-deploy
sudo install -m 755 deploy/deploy-ssh.sh  /usr/local/bin/marcelo-imoveis-deploy-ssh
sudo install -m 755 deploy/backup-banco.sh /usr/local/bin/marcelo-imoveis-backup
sudo install -m 644 deploy/systemd/marcelo-imoveis.service /etc/systemd/system/
sudo install -m 644 deploy/cron/marcelo-imoveis /etc/cron.d/marcelo-imoveis
sudo install -m 644 deploy/nginx/marcelo-imoveis.conf /etc/nginx/sites-available/marcelo-imoveis
sudo sed -i 's/DOMINIO.com.br/marceloimoveissorocaba.com.br/g' /etc/nginx/sites-available/marcelo-imoveis
sudo ln -s /etc/nginx/sites-available/marcelo-imoveis /etc/nginx/sites-enabled/
sudo rm /etc/nginx/sites-enabled/default
sudo systemctl daemon-reload && sudo systemctl enable marcelo-imoveis
```

O certificado só sai depois que o domínio apontar para o servidor
(virada, Fase 7). Para testar antes, use um subdomínio provisório
(ex.: `novo.marceloimoveissorocaba.com.br`) apontado para o IP fixo,
porque o login do painel exige HTTPS.

## 3. Primeiro deploy

```bash
sudo marcelo-imoveis-deploy "$(git rev-parse origin/main)"
```

O script baixa o commit, roda `npm ci`, as migrações do banco e o build,
troca o site para a versão nova e confere o `/api/health`. Se o banco não
responder, volta sozinho para a versão anterior. Ficam as 3 últimas.

## 4. Deploy pelo GitHub (opcional)

1. No servidor, crie o usuário que só faz deploy:

   ```bash
   sudo adduser --disabled-password --gecos "" deploy
   echo 'deploy ALL=(root) NOPASSWD: /usr/local/sbin/marcelo-imoveis-deploy' | sudo tee /etc/sudoers.d/50-deploy
   sudo chmod 440 /etc/sudoers.d/50-deploy && sudo visudo -cf /etc/sudoers.d/50-deploy
   ```

2. No seu computador: `ssh-keygen -t ed25519 -f deploy_marcelo -N ""`.
3. No servidor, em `/home/deploy/.ssh/authorized_keys` (uma linha):

   ```
   command="/usr/local/bin/marcelo-imoveis-deploy-ssh",restrict ssh-ed25519 AAAA...
   ```

   Com isso a chave só consegue publicar um commit; não abre terminal.
4. No firewall do Lightsail a porta 22 está restrita ao seu IP, e o
   GitHub usa IPs que mudam. Para o deploy pelo GitHub funcionar, a 22
   precisa ficar aberta para todos (o SSH só aceita chave, e o fail2ban
   bloqueia tentativas). Se preferir mantê-la fechada, pule esta seção e
   faça o deploy à mão (seção 3).
5. No GitHub (Settings → Secrets and variables → Actions):
   - segredos `DEPLOY_SSH_HOST`, `DEPLOY_SSH_KEY` (conteúdo de
     `deploy_marcelo`) e `DEPLOY_SSH_KNOWN_HOSTS` (`ssh-keyscan -t ed25519 IP`);
   - variável `DEPLOY_AWS_ATIVO` = `sim`.
6. Actions → **Deploy AWS** → Run workflow (só a partir do `main`).

## 5. Migração dos dados (Fase 5)

Na ordem, com o site antigo ainda no ar:

1. **Banco**: restaure o backup do Neon no Postgres novo
   (`pg_restore --no-owner -d "postgresql://imoveis:SENHA@127.0.0.1/imoveis" banco.dump`).
2. **Fotos para o S3**, a partir da pasta do backup (`baixar-midia.mjs`).
   Se as fotos vieram de um **ZIP do Supabase**, deixe-as em
   `midia/properties/<id>/<arquivo>` dentro da pasta do backup e gere o
   manifesto antes (só lê os arquivos):

   ```bash
   node scripts/migracao/gerar-manifesto-zip.mjs ../backup-marcelo-imoveis
   ```

   Depois, o ensaio e o envio:

   ```bash
   node --env-file=.env.aws.local scripts/migracao/subir-midia-s3.mjs ../backup-marcelo-imoveis            # ensaio
   node --env-file=.env.aws.local scripts/migracao/subir-midia-s3.mjs ../backup-marcelo-imoveis --aplicar
   ```

3. **URLs no banco novo** (aponta para o S3 só o que já está lá; guarda
   um arquivo para desfazer):

   ```bash
   node --env-file=.env.aws.local scripts/migracao/reescrever-urls.mjs ../backup-marcelo-imoveis            # ensaio
   node --env-file=.env.aws.local scripts/migracao/reescrever-urls.mjs ../backup-marcelo-imoveis --aplicar
   ```

   `.env.aws.local` tem `DATABASE_URL` do banco **novo** e as `S3_*`
   (`S3_REGION="us-east-2"`), mais `AWS_ACCESS_KEY_ID` e
   `AWS_SECRET_ACCESS_KEY` do usuário IAM. Ele fica na pasta do
   repositório, e o `.gitignore` (`.env*.local`) já o deixa fora dos commits.
   Rode pelo túnel SSH (`ssh -L 5433:127.0.0.1:5432 ...`) ou no servidor.
4. Preencha `S3_*` e `REDIS_URL` no `shared/.env` e faça um deploy (as
   variáveis entram no build).
5. Confira no endereço provisório: fotos, upload de foto e de vídeo no
   painel, login com 2FA, formulário de contato e aviso por e-mail.

## 6. Na virada (Fase 7)

- Atualize a **política de privacidade**: ela cita Vercel, Neon,
  Supabase e Upstash como operadores; passa a ser AWS (e Resend).
- Desligue os workflows `backup.yml` e `retencao.yml` (o banco local não
  é alcançável pelo GitHub; o cron do servidor assume) e o `monitor.yml`
  pode continuar, apontado para o domínio.
- Só depois de alguns dias estáveis: desligar Vercel, Neon, Supabase e
  Upstash, mantendo os backups baixados.

## Voltar atrás

- Versão do site: `sudo ln -sfn /srv/marcelo-imoveis/releases/<anterior> /srv/marcelo-imoveis/current && sudo systemctl restart marcelo-imoveis`.
- URLs das fotos: `reescrever-urls.mjs --desfazer <arquivo desfazer-urls-*.json>`.
- Site inteiro: o DNS volta para a Vercel, que segue no ar até o fim.
