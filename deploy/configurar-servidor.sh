#!/usr/bin/env bash
# =====================================================================
# Marcelo Imóveis — Fase 2: configuração base do servidor Lightsail
# Ubuntu 24.04 LTS. Rodar como root (sudo), a partir do usuário ubuntu:
#
#   sudo NOVO_USUARIO=gestor bash ~/configurar-servidor.sh
#
# Idempotente: pode rodar de novo sem estragar nada.
# NÃO instala PostgreSQL, Redis, Nginx nem o site (isso é a Fase 3/4).
# =====================================================================
set -euo pipefail

NOVO_USUARIO="${NOVO_USUARIO:-gestor}"
USUARIO_APP="app"
NODE_MAJOR="22"
SWAP_GB="2"
FUSO="America/Sao_Paulo"

passo() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
aviso() { printf '\033[1;33m[aviso] %s\033[0m\n' "$*"; }
erro()  { printf '\033[1;31m[erro] %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || erro "Rode com sudo: sudo NOVO_USUARIO=$NOVO_USUARIO bash $0"
. /etc/os-release
[ "${ID:-}" = "ubuntu" ] || erro "Este script é para Ubuntu (encontrado: ${ID:-desconhecido})."
[ "${VERSION_ID:-}" = "24.04" ] || aviso "Feito para Ubuntu 24.04; este é ${VERSION_ID:-?}. Seguindo mesmo assim."
[[ "$NOVO_USUARIO" =~ ^[a-z][a-z0-9_-]{1,31}$ ]] || erro "NOVO_USUARIO inválido: use letras minúsculas, números, - ou _."
[ "$NOVO_USUARIO" != "root" ] && [ "$NOVO_USUARIO" != "$USUARIO_APP" ] || erro "Escolha outro nome para NOVO_USUARIO."

# A chave SSH que já funciona: a do usuário que chamou o sudo (ubuntu)
ORIGEM="${SUDO_USER:-ubuntu}"
CHAVES_ORIGEM="$(getent passwd "$ORIGEM" | cut -d: -f6)/.ssh/authorized_keys"
[ -s "$CHAVES_ORIGEM" ] || erro "Não achei chaves SSH em $CHAVES_ORIGEM. Rode a partir do usuário que entra por SSH."

export DEBIAN_FRONTEND=noninteractive

passo "Atualizando o sistema"
apt-get update -qq
apt-get -y -qq -o Dpkg::Options::="--force-confold" upgrade
apt-get install -y -qq ca-certificates curl gnupg git build-essential \
  ufw fail2ban unattended-upgrades htop jq unzip

passo "Fuso horário: $FUSO"
timedatectl set-timezone "$FUSO"

passo "Atualizações de segurança automáticas"
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'CONF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
CONF
# Reinício automático desligado: reiniciar derruba o site. Fazemos à mão.

passo "Swap de ${SWAP_GB} GB"
if swapon --show=NAME --noheadings | grep -q '^/swapfile$'; then
  echo "Swap já existe."
else
  fallocate -l "${SWAP_GB}G" /swapfile
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
cat > /etc/sysctl.d/90-marcelo-imoveis.conf <<'CONF'
vm.swappiness=10
CONF
sysctl --system >/dev/null

passo "Usuário administrativo: $NOVO_USUARIO"
if ! id "$NOVO_USUARIO" >/dev/null 2>&1; then
  adduser --disabled-password --gecos "" "$NOVO_USUARIO" >/dev/null
fi
usermod -aG sudo "$NOVO_USUARIO"
# sudo sem senha: o usuário não tem senha (login só por chave).
echo "$NOVO_USUARIO ALL=(ALL) NOPASSWD:ALL" > "/etc/sudoers.d/90-$NOVO_USUARIO"
chmod 440 "/etc/sudoers.d/90-$NOVO_USUARIO"
visudo -cf "/etc/sudoers.d/90-$NOVO_USUARIO" >/dev/null || erro "Arquivo sudoers inválido."

HOME_NOVO="$(getent passwd "$NOVO_USUARIO" | cut -d: -f6)"
install -d -m 700 -o "$NOVO_USUARIO" -g "$NOVO_USUARIO" "$HOME_NOVO/.ssh"
install -m 600 -o "$NOVO_USUARIO" -g "$NOVO_USUARIO" "$CHAVES_ORIGEM" "$HOME_NOVO/.ssh/authorized_keys"
# Leva o script de conferência junto, se estiver ao lado deste
DIR_SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ -f "$DIR_SCRIPT/verificar-servidor.sh" ]; then
  install -m 755 -o "$NOVO_USUARIO" -g "$NOVO_USUARIO" "$DIR_SCRIPT/verificar-servidor.sh" "$HOME_NOVO/verificar-servidor.sh"
fi

passo "Usuário do site: $USUARIO_APP (sem sudo, sem login SSH)"
if ! id "$USUARIO_APP" >/dev/null 2>&1; then
  adduser --system --group --home /srv/marcelo-imoveis --shell /bin/bash "$USUARIO_APP" >/dev/null
fi
install -d -m 750 -o "$USUARIO_APP" -g "$USUARIO_APP" /srv/marcelo-imoveis
# O admin entra no grupo do app para conseguir ler logs e fazer deploy
usermod -aG "$USUARIO_APP" "$NOVO_USUARIO"

passo "SSH: só chave, sem root"
# O sshd usa o PRIMEIRO valor que encontra. O Ubuntu do Lightsail já traz
# 60-cloudimg-settings.conf; o "10-" garante que estas regras valem.
cat > /etc/ssh/sshd_config.d/10-marcelo-imoveis.conf <<CONF
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
PermitEmptyPasswords no
X11Forwarding no
MaxAuthTries 4
LoginGraceTime 30
DenyUsers $USUARIO_APP
CONF
sshd -t || erro "Configuração do SSH inválida; nada foi recarregado."
systemctl reload ssh 2>/dev/null || systemctl restart ssh

passo "Firewall do Ubuntu (UFW)"
ufw default deny incoming >/dev/null
ufw default allow outgoing >/dev/null
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw --force enable >/dev/null
ufw status verbose

passo "fail2ban (bloqueia quem erra o SSH repetidas vezes)"
cat > /etc/fail2ban/jail.d/marcelo-imoveis.local <<'CONF'
[sshd]
enabled  = true
backend  = systemd
maxretry = 5
findtime = 10m
bantime  = 1h
CONF
systemctl enable --now fail2ban >/dev/null
systemctl restart fail2ban

passo "Node.js $NODE_MAJOR (repositório oficial NodeSource)"
if ! node -v 2>/dev/null | grep -q "^v${NODE_MAJOR}\."; then
  install -d -m 755 /etc/apt/keyrings
  curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key \
    | gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg
  echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_${NODE_MAJOR}.x nodistro main" \
    > /etc/apt/sources.list.d/nodesource.list
  apt-get update -qq
  apt-get install -y -qq nodejs
fi
node -v
npm -v

passo "Pronto"
IP_PUBLICO="$(curl -fsS --max-time 5 https://checkip.amazonaws.com 2>/dev/null || echo SEU_IP_FIXO)"
cat <<FIM

Fase 2 aplicada. ANTES de fechar este terminal, abra outro e teste:

  ssh -i ~/.ssh/marcelo_lightsail ${NOVO_USUARIO}@${IP_PUBLICO}
  sudo whoami          # deve responder: root
  bash ~/verificar-servidor.sh

Se o login falhar, não feche esta sessão: o usuário ${ORIGEM} continua funcionando.
FIM
