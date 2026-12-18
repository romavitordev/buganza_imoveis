#!/usr/bin/env bash
# Confere o servidor depois do configurar-servidor.sh. Só lê, não muda nada.
# Uso: bash ~/verificar-servidor.sh   (cole a saída para o Claude)
set -u
ok=0; falha=0
checar() { if eval "$2" >/dev/null 2>&1; then echo "✅ $1"; ok=$((ok+1)); else echo "❌ $1"; falha=$((falha+1)); fi; }

echo "== Sistema"
echo "   $(lsb_release -ds 2>/dev/null) · $(uname -r) · $(nproc) CPU · $(free -h | awk '/Mem:/{print $2}') RAM · disco livre $(df -h / | awk 'NR==2{print $4}')"
checar "Fuso America/Sao_Paulo" '[ "$(timedatectl show -p Timezone --value)" = America/Sao_Paulo ]'
checar "Swap ligada" '[ "$(swapon --noheadings | wc -l)" -ge 1 ]'
checar "Atualizações automáticas ligadas" 'systemctl is-enabled unattended-upgrades'

echo "== Acesso"
checar "Login de root pelo SSH bloqueado" 'sudo sshd -T | grep -qx "permitrootlogin no"'
checar "Login com senha pelo SSH bloqueado" 'sudo sshd -T | grep -qx "passwordauthentication no"'
checar "Usuário app sem acesso SSH" 'sudo sshd -T | grep -q "^denyusers.*app"'
checar "Seu usuário tem sudo" 'sudo -n true'
checar "Usuário app existe com /srv/marcelo-imoveis" '[ "$(getent passwd app | cut -d: -f6)" = /srv/marcelo-imoveis ]'

echo "== Proteção"
checar "Firewall (UFW) ativo" 'sudo ufw status | grep -q "Status: active"'
checar "UFW libera 22, 80 e 443" 'sudo ufw status | grep -q "OpenSSH" && sudo ufw status | grep -q "^80/tcp" && sudo ufw status | grep -q "^443/tcp"'
checar "fail2ban rodando" 'systemctl is-active fail2ban'

echo "== Node"
checar "Node 22 instalado" 'node -v | grep -q "^v22\."'
echo "   node $(node -v 2>/dev/null) · npm $(npm -v 2>/dev/null)"

echo
echo "Resultado: $ok ok, $falha com problema."
[ "$falha" -eq 0 ] && echo "Servidor pronto para a Fase 3." || echo "Mande esta saída para o Claude."
