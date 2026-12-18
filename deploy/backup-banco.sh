#!/usr/bin/env bash
# Backup do PostgreSQL local. Instalado em /usr/local/bin/marcelo-imoveis-backup.
# Lê de shared/.env: DATABASE_URL e, para a cópia no S3 (opcional),
# BACKUP_S3_BUCKET, S3_REGION, AWS_ACCESS_KEY_ID e AWS_SECRET_ACCESS_KEY.
set -euo pipefail
BASE=/srv/marcelo-imoveis
DIR="$BASE/backups"
DIAS=14
mkdir -p "$DIR"

ler() { grep -E "^$1=" "$BASE/shared/.env" | head -1 | cut -d= -f2- | tr -d '"' || true; }
DATABASE_URL="$(ler DATABASE_URL)"
BACKUP_S3_BUCKET="$(ler BACKUP_S3_BUCKET)"

ARQ="$DIR/banco-$(date +%Y-%m-%d-%H%M).dump"
pg_dump --format=custom --no-owner --no-privileges --dbname="$DATABASE_URL" --file="$ARQ"
pg_restore --list "$ARQ" > /dev/null   # confere se o arquivo abre
echo "$(date -Is) ok $(du -h "$ARQ" | cut -f1) $ARQ"

if [ -n "${BACKUP_S3_BUCKET:-}" ]; then
  # O cron não carrega o .env, então a chave e a região vão daqui para o aws.
  export AWS_ACCESS_KEY_ID="$(ler AWS_ACCESS_KEY_ID)"
  export AWS_SECRET_ACCESS_KEY="$(ler AWS_SECRET_ACCESS_KEY)"
  export AWS_DEFAULT_REGION="$(ler S3_REGION)"
  if ! command -v aws >/dev/null; then
    echo "$(date -Is) ERRO: aws não instalado; backup ficou só no servidor" >&2
  elif ! aws s3 cp "$ARQ" "s3://$BACKUP_S3_BUCKET/banco/$(basename "$ARQ")" --only-show-errors; then
    echo "$(date -Is) ERRO: cópia para o S3 falhou; backup ficou só no servidor" >&2
  fi
fi

find "$DIR" -name 'banco-*.dump' -mtime +"$DIAS" -delete
