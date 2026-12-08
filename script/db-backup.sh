#!/usr/bin/env bash
# Backup do banco com restauração testada.
#
# 1. Copia o banco (pg_dump) com o cliente da mesma versão do servidor
# 2. Restaura a cópia num Postgres descartável e confere tabela por tabela
# 3. Criptografa a cópia (AES-256, gpg) e apaga a versão aberta
#
# Uso:  DB_URL=... BACKUP_PASSPHRASE=... [OUT_DIR=backup] bash script/db-backup.sh
# Precisa de Docker e gpg. Usado pelo workflow .github/workflows/db-backup.yml.
set -euo pipefail
export MSYS_NO_PATHCONV=1 # Git Bash no Windows: não reescrever /backup

: "${DB_URL:?defina DB_URL (conexão direta do Neon)}"
: "${BACKUP_PASSPHRASE:?defina BACKUP_PASSPHRASE}"
export DB_URL

OUT_DIR="${OUT_DIR:-backup}"
mkdir -p "$OUT_DIR"
OUT_DIR="$(cd "$OUT_DIR" && pwd)"
HOST_DIR="$(cd "$OUT_DIR" && (pwd -W 2>/dev/null || pwd))"
SUMMARY="${GITHUB_STEP_SUMMARY:-/dev/null}"
NET="${BACKUP_NETWORK:-cunoku-backup}"
RESTORE="cunoku-restore-$$"
export RESTORE_URL="postgres://postgres:restore@$RESTORE:5432/postgres"
PASS_FILE="$(mktemp)"
chmod 600 "$PASS_FILE"
printf '%s' "$BACKUP_PASSPHRASE" > "$PASS_FILE"

cleanup() {
  docker rm -f "$RESTORE" >/dev/null 2>&1 || true
  rm -f "$OUT_DIR/cunoku.dump" "$OUT_DIR/check.dump" "$PASS_FILE"
}
trap cleanup EXIT

docker network inspect "$NET" >/dev/null 2>&1 || docker network create "$NET" >/dev/null

# Roda um comando num contêiner do Postgres, com as URLs e a pasta do backup
MAJOR=17
in_pg() {
  docker run --rm --network "$NET" -e DB_URL -e RESTORE_URL -e SQL -v "$HOST_DIR:/backup" "postgres:$MAJOR" sh -c "$1"
}
# $1 = DB_URL ou RESTORE_URL; $2 = consulta
query() {
  export SQL="$2"
  in_pg "psql \"\$$1\" -v ON_ERROR_STOP=1 -tAc \"\$SQL\""
}

echo "→ Versão do servidor"
num="$(query DB_URL "SHOW server_version_num" | tr -d '[:space:]')"
MAJOR=$((num / 10000))
if [ "$MAJOR" -lt 17 ]; then MAJOR=17; fi
echo "  Postgres $num (cliente $MAJOR)"

echo "→ Copiando o banco"
in_pg 'pg_dump "$DB_URL" --format=custom --no-owner --no-privileges --file=/backup/cunoku.dump'
ls -lh "$OUT_DIR/cunoku.dump"

echo "→ Restaurando num Postgres descartável"
docker run -d --name "$RESTORE" --network "$NET" -e POSTGRES_PASSWORD=restore "postgres:$MAJOR" >/dev/null
for _ in $(seq 1 60); do
  if docker exec "$RESTORE" pg_isready -U postgres -h 127.0.0.1 >/dev/null 2>&1; then break; fi
  sleep 1
done
in_pg 'pg_restore --dbname="$RESTORE_URL" --no-owner --no-privileges --exit-on-error /backup/cunoku.dump'

echo "→ Conferindo tabela por tabela"
tables="$(query DB_URL "SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY 1")"
if [ -z "$tables" ]; then
  echo "Nenhuma tabela no banco de origem" >&2
  exit 1
fi
{
  echo "### Backup de $(date -u +%Y-%m-%d)"
  echo
  echo "| Tabela | Banco agora | Cópia restaurada |"
  echo "| --- | ---: | ---: |"
} >> "$SUMMARY"
failed=0
for t in $tables; do
  src="$(query DB_URL "SELECT COUNT(*) FROM public.\"$t\"" | tr -d '[:space:]')"
  dst="$( (query RESTORE_URL "SELECT COUNT(*) FROM public.\"$t\"" 2>/dev/null || true) | tr -d '[:space:]')"
  printf '  %-24s %8s %8s\n' "$t" "$src" "${dst:-faltando}"
  echo "| $t | $src | ${dst:-faltando} |" >> "$SUMMARY"
  if [ -z "$dst" ]; then
    echo "::error::Tabela $t não voltou na restauração"
    failed=1
  elif [ "$src" -gt 0 ] && [ "$dst" -eq 0 ]; then
    echo "::error::Tabela $t voltou vazia ($src linhas no banco)"
    failed=1
  fi
done
if [ "$failed" -ne 0 ]; then exit 1; fi

echo "→ Criptografando"
name="cunoku-$(date -u +%Y-%m-%d).dump.gpg"
gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-file "$PASS_FILE" \
  --symmetric --cipher-algo AES256 --output "$OUT_DIR/$name" "$OUT_DIR/cunoku.dump"
# Prova que a senha abre o arquivo antes de guardar
gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-file "$PASS_FILE" \
  --output "$OUT_DIR/check.dump" --decrypt "$OUT_DIR/$name"
cmp -s "$OUT_DIR/check.dump" "$OUT_DIR/cunoku.dump" || { echo "A cópia criptografada não abre igual" >&2; exit 1; }
ls -lh "$OUT_DIR/$name"

if [ -n "${GITHUB_ENV:-}" ]; then echo "BACKUP_NAME=$name" >> "$GITHUB_ENV"; fi
echo "✓ Backup pronto: $OUT_DIR/$name"
