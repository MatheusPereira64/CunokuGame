#!/usr/bin/env bash
# Restaura um backup criptografado (cunoku-AAAA-MM-DD.dump.gpg) num banco VAZIO.
#
# Uso:  BACKUP_PASSPHRASE=... TARGET_URL=... bash script/db-restore.sh cunoku-2026-12-08.dump.gpg
#
# O banco de destino precisa estar vazio (ex.: um branch novo no Neon): o script se recusa
# a escrever por cima de tabelas que já existem. Precisa de Docker e gpg.
set -euo pipefail
export MSYS_NO_PATHCONV=1 # Git Bash no Windows: não reescrever /backup

FILE="${1:?informe o arquivo .dump.gpg}"
: "${TARGET_URL:?defina TARGET_URL (banco vazio de destino)}"
: "${BACKUP_PASSPHRASE:?defina BACKUP_PASSPHRASE}"
export TARGET_URL
[ -f "$FILE" ] || { echo "Arquivo não encontrado: $FILE" >&2; exit 1; }

WORK="$(mktemp -d)"
HOST_DIR="$(cd "$WORK" && (pwd -W 2>/dev/null || pwd))"
PASS_FILE="$WORK/pass"
trap 'rm -rf "$WORK"' EXIT
printf '%s' "$BACKUP_PASSPHRASE" > "$PASS_FILE"
chmod 600 "$PASS_FILE"

echo "→ Abrindo o arquivo"
gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-file "$PASS_FILE" \
  --output "$WORK/cunoku.dump" --decrypt "$FILE"
rm -f "$PASS_FILE"

NET="${BACKUP_NETWORK:-host}"
in_pg() { docker run --rm --network "$NET" -e TARGET_URL -v "$HOST_DIR:/backup" postgres:17 sh -c "$1"; }

existing="$(in_pg 'psql "$TARGET_URL" -tAc "SELECT COUNT(*) FROM pg_tables WHERE schemaname = '"'"'public'"'"'"' | tr -d '[:space:]')"
if [ "$existing" != "0" ]; then
  echo "O banco de destino já tem $existing tabela(s). Restaure num banco vazio (ex.: um branch novo no Neon)." >&2
  exit 1
fi

echo "→ Restaurando"
in_pg 'pg_restore --dbname="$TARGET_URL" --no-owner --no-privileges --exit-on-error /backup/cunoku.dump'
in_pg 'psql "$TARGET_URL" -tAc "SELECT '"'"'contas: '"'"' || COUNT(*) FROM rank_players"'
echo "✓ Restaurado"
