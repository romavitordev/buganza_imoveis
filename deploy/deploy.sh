#!/usr/bin/env bash
# =====================================================================
# Deploy no servidor próprio (AWS Lightsail) — Marcelo Imóveis
#
# Instalado em /usr/local/sbin/marcelo-imoveis-deploy (dono root, 755).
# Fica FORA de /srv/marcelo-imoveis de propósito: aquela pasta é do
# usuário app, e um script que roda como root não pode ser trocável por ele.
# Chamado pelo workflow .github/workflows/deploy.yml via SSH, pelo
# usuário "deploy", cuja chave só pode rodar ESTE comando (ver
# DEPLOY-AWS.md). Também pode ser rodado à mão:
#
#   sudo marcelo-imoveis-deploy <sha do commit, 40 caracteres>
#
# Cada deploy vira uma pasta nova em releases/. O site só troca para ela
# depois de instalar, migrar o banco e compilar sem erro; se o
# /api/health não responder com o banco ok, volta para a versão anterior.
# =====================================================================
set -euo pipefail

REF="${1:-}"
REF="${REF//[[:space:]]/}"
if [[ ! "$REF" =~ ^[0-9a-f]{40}$ ]]; then
  echo "uso: deploy.sh <sha do commit com 40 caracteres>" >&2
  exit 2
fi

BASE=/srv/marcelo-imoveis
REPO=https://github.com/romavitordev/buganza_imoveis.git
SERVICO=marcelo-imoveis
MANTER=3
DEST="$BASE/releases/$(date +%Y%m%d-%H%M%S)-${REF:0:7}"

como_app() { runuser -u app -- env HOME="$BASE" NEXT_TELEMETRY_DISABLED=1 "$@"; }

exec 9>"$BASE/deploy.lock"
flock -n 9 || { echo "Outro deploy em andamento." >&2; exit 1; }

echo "==> Baixando $REF"
como_app mkdir -p "$DEST"
como_app git -C "$DEST" init -q
como_app git -C "$DEST" fetch -q --depth 1 "$REPO" "$REF"
como_app git -C "$DEST" checkout -q FETCH_HEAD

# .env de produção fica fora das releases (e fora do Git)
como_app ln -s "$BASE/shared/.env" "$DEST/.env"

cd "$DEST"
echo "==> npm ci"
como_app npm ci --no-audit --no-fund
echo "==> Migrações do banco"
como_app npx prisma migrate deploy
echo "==> Build"
como_app npm run build

ANTERIOR="$(readlink -f "$BASE/current" 2>/dev/null || true)"

trocar_para() {
  ln -sfn "$1" "$BASE/current.novo"
  mv -T "$BASE/current.novo" "$BASE/current"
  systemctl restart "$SERVICO"
}

saudavel() {
  # /api/health devolve 503 quando só as fotos falham; o que importa aqui
  # é o app subir e falar com o banco, então confere o corpo.
  for _ in $(seq 1 30); do
    if curl -sS --max-time 5 http://127.0.0.1:3000/api/health 2>/dev/null \
      | grep -q '"banco":"ok"'; then
      return 0
    fi
    sleep 2
  done
  return 1
}

echo "==> Publicando"
trocar_para "$DEST"
if ! saudavel; then
  echo "!! /api/health não respondeu com o banco ok." >&2
  if [ -n "$ANTERIOR" ] && [ -d "$ANTERIOR" ]; then
    echo "!! Voltando para $(basename "$ANTERIOR")" >&2
    trocar_para "$ANTERIOR"
  fi
  exit 1
fi

echo "==> Limpando releases antigas (mantém $MANTER)"
ATUAL="$(basename "$(readlink -f "$BASE/current")")"
# Apaga como o usuário app (nunca como root dentro da pasta dele)
como_app find "$BASE/releases" -mindepth 1 -maxdepth 1 -type d -printf '%T@ %f\n' \
  | sort -rn | tail -n +$((MANTER + 1)) | cut -d' ' -f2 | while read -r velha; do
    [ "$velha" = "$ATUAL" ] && continue
    como_app rm -rf -- "$BASE/releases/$velha"
  done

echo "✅ No ar: $(basename "$DEST")"
