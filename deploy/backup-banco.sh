#!/usr/bin/env bash
# Backup do PostgreSQL local. Instalado em /usr/local/bin/marcelo-imoveis-backup.
# Lê DATABASE_URL e BACKUP_S3_BUCKET (opcional) de shared/.env.
set -euo pipefail
BASE=/srv/marcelo-imoveis
DIR="$BASE/backups"
DIAS=14
mkdir -p "$DIR"

DATABASE_URL="$(grep -E '^DATABASE_URL=' "$BASE/shared/.env" | head -1 | cut -d= -f2- | tr -d '"')"
BACKUP_S3_BUCKET="$(grep -E '^BACKUP_S3_BUCKET=' "$BASE/shared/.env" | head -1 | cut -d= -f2- | tr -d '"' || true)"

ARQ="$DIR/banco-$(date +%Y-%m-%d-%H%M).dump"
pg_dump --format=custom --no-owner --no-privileges --dbname="$DATABASE_URL" --file="$ARQ"
pg_restore --list "$ARQ" > /dev/null   # confere se o arquivo abre
echo "$(date -Is) ok $(du -h "$ARQ" | cut -f1) $ARQ"

if [ -n "${BACKUP_S3_BUCKET:-}" ] && command -v aws >/dev/null; then
  aws s3 cp "$ARQ" "s3://$BACKUP_S3_BUCKET/banco/$(basename "$ARQ")" --only-show-errors
fi

find "$DIR" -name 'banco-*.dump' -mtime +"$DIAS" -delete
