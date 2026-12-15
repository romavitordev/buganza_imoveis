#!/usr/bin/env bash
# Instalado em /usr/local/bin/marcelo-imoveis-deploy-ssh.
# Comando forçado da chave do usuário "deploy" (command= no
# authorized_keys). Só aceita um sha de commit e repassa para o deploy.sh,
# que o sudoers libera apenas com esse caminho exato.
set -euo pipefail
REF="${SSH_ORIGINAL_COMMAND:-}"
REF="${REF//[[:space:]]/}"
[[ "$REF" =~ ^[0-9a-f]{40}$ ]] || { echo "recusado" >&2; exit 2; }
exec sudo -n /usr/local/sbin/marcelo-imoveis-deploy "$REF"
