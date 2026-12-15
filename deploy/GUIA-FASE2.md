# Fase 2 — Criar o servidor na AWS Lightsail

Resultado esperado: servidor Ubuntu em São Paulo, com IP fixo, firewall,
acesso SSH só por chave e um usuário administrativo próprio. Ele ainda
NÃO recebe o tráfego do site. Nada da produção atual muda.

Tempo estimado: uns 30 minutos.

---

## Passo 1 — Gerar a sua chave SSH (no seu computador)

No terminal do Windows (PowerShell) ou Linux:

```bash
ssh-keygen -t ed25519 -C "marcelo-imoveis-lightsail" -f ~/.ssh/marcelo_lightsail
```

Defina uma senha para a chave quando ele pedir. Isso cria dois arquivos:

- `~/.ssh/marcelo_lightsail` → chave PRIVADA. Nunca envie a ninguém.
- `~/.ssh/marcelo_lightsail.pub` → chave PÚBLICA. É essa que vai para a AWS.

> Guarde uma cópia da chave privada num lugar seguro (gerenciador de
> senhas, por exemplo). Sem ela, o acesso volta a ser só pelo console da AWS.

## Passo 2 — Criar a instância

No console da AWS, abra o **Lightsail** e clique em **Criar instância**.

1. **Local da instância:** troque a região para **São Paulo (sa-east-1)**.
   Zona: pode deixar a sugerida (`sa-east-1a`).
2. **Plataforma:** Linux/Unix.
3. **Blueprint:** **Somente sistema operacional (OS Only)** → **Ubuntu 24.04 LTS**.
   Não use blueprints prontos (Node.js, Nginx etc.): a configuração é
   feita pelo script, para sabermos exatamente o que está instalado.
4. **Chave SSH:** clique em **Alterar o par de chaves SSH** → **Fazer upload**
   e envie o arquivo `marcelo_lightsail.pub` do Passo 1.
5. **Backups automáticos (snapshots):** pode ligar. É cobrado à parte,
   mas salva o disco inteiro todo dia. Decidimos isso de vez na Fase 8.
6. **Plano:** 4 GB de RAM, 2 vCPUs, 80 GB SSD (o do nosso plano, US$ 24/mês).
   Confira o preço na tela antes de confirmar.
7. **Nome:** `marcelo-imoveis-prod`.
8. Clique em **Criar instância** e espere o status ficar **Em execução**.

## Passo 3 — IP fixo

1. Lightsail → aba **Rede** → **Criar IP estático**.
2. Região São Paulo, anexe à instância `marcelo-imoveis-prod`.
3. Nome: `marcelo-imoveis-ip`.
4. Anote o IP. Ele é o que vai no DNS do Registro.br na Fase 7.

> IP estático anexado a uma instância não tem custo. Se a instância for
> apagada e o IP ficar solto, ele passa a ser cobrado.

## Passo 4 — Firewall da AWS

Na instância → aba **Rede** → **Firewall IPv4**, deixe só estas regras:

| Aplicativo | Porta | Origem |
|---|---|---|
| SSH | 22 | **Seu IP** (marque "Restringir ao endereço IP" e use o seu IP atual) |
| HTTP | 80 | Qualquer |
| HTTPS | 443 | Qualquer |

Faça o mesmo em **Firewall IPv6** (SSH só se você usa IPv6; HTTP e HTTPS abertos).

Nunca abra 5432 (PostgreSQL) nem 6379 (Redis). Eles ficam só dentro do
servidor.

> Se o seu IP de casa mudar e o SSH parar de responder, entre pelo
> console da AWS e atualize a regra da porta 22.
> O botão "Conectar usando SSH" do próprio console continua funcionando.

## Passo 5 — Primeiro acesso

```bash
ssh -i ~/.ssh/marcelo_lightsail ubuntu@SEU_IP_FIXO
```

O usuário padrão do Ubuntu no Lightsail é `ubuntu`.

## Passo 6 — Rodar o script de configuração

Copie os dois scripts para o servidor (do seu computador, na pasta do
repositório):

```bash
scp -i ~/.ssh/marcelo_lightsail deploy/configurar-servidor.sh deploy/verificar-servidor.sh ubuntu@SEU_IP_FIXO:~
```

No servidor:

```bash
sudo NOVO_USUARIO=gestor bash ~/configurar-servidor.sh
```

`NOVO_USUARIO` é o nome do seu usuário administrativo (troque se quiser).
O script:

- atualiza o sistema e liga as atualizações de segurança automáticas;
- acerta o fuso para America/Sao_Paulo;
- cria 2 GB de swap (o `next build` precisa de folga de memória);
- cria o seu usuário com `sudo` e copia a mesma chave SSH;
- cria o usuário `app`, sem `sudo`, que vai rodar o site na Fase 4;
- desliga login por senha e login como root no SSH;
- liga o firewall do Ubuntu (UFW) com SSH, 80 e 443, e o fail2ban contra
  tentativas de senha;
- instala Node.js 22 (a mesma versão do CI), Git e ferramentas de build.

Ele pode ser rodado de novo sem estragar nada.

## Passo 7 — Testar o novo usuário (ANTES de fechar a sessão atual)

Abra **outro** terminal, sem fechar o primeiro:

```bash
ssh -i ~/.ssh/marcelo_lightsail gestor@SEU_IP_FIXO
sudo whoami     # tem que responder: root
```

Se entrou, rode a conferência:

```bash
bash ~/verificar-servidor.sh
```

Se tudo sair ✅, a Fase 2 está concluída. Me mande a saída do
`verificar-servidor.sh` (ela não mostra senha nem chave).

> Se o login do novo usuário falhar, NÃO feche o primeiro terminal. Me
> mande o erro: o usuário `ubuntu` continua funcionando.

## Passo 8 — Snapshot inicial

Lightsail → instância → **Snapshots** → **Criar snapshot**, nome
`fase2-servidor-base`. É o ponto de volta se algo der errado na Fase 3.

---

### O que ainda NÃO está instalado (fica para a Fase 3)

PostgreSQL, Redis, Nginx, PM2/systemd do site e Certbot.
