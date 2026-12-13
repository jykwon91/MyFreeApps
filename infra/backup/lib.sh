# shellcheck shell=bash
# Shared by backup.sh, check.sh, restore.sh and install.sh. Source it; don't run it.
#
# Everything is derived from the app's slug, which is its compose project, its
# Postgres database and its Postgres role (test_backup_app_conformance.py).
set -euo pipefail
umask 077

BACKUP_LIB_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$BACKUP_LIB_DIR/../.." && pwd)"
BACKUP_CONFIG="${BACKUP_CONFIG:-/etc/myfreeapps-backup.env}"

log() { echo "$*"; }
warn() { echo "WARNING: $*" >&2; }
die() { echo "ERROR: $*" >&2; exit 1; }

# env_value <file> <KEY>: the last assignment of KEY, read literally (env files
# hold values with `$` in them, so they are never sourced). Empty when absent.
env_value() {
  [ -f "$1" ] || return 0
  sed -n "s/^$2=//p" "$1" | tail -n 1 | tr -d '\r' | sed -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'\$/\1/"
}

load_config() {
  [ -f "$BACKUP_CONFIG" ] || die "missing $BACKUP_CONFIG (start from infra/backup/backup.env.example)"
  BACKUP_ROOT="$(env_value "$BACKUP_CONFIG" BACKUP_ROOT)"
  BACKUP_ROOT="${BACKUP_ROOT:-/var/backups/myfreeapps}"
  RETENTION_DAYS="$(env_value "$BACKUP_CONFIG" RETENTION_DAYS)"
  RETENTION_DAYS="${RETENTION_DAYS:-30}"
  [[ "$RETENTION_DAYS" =~ ^[1-9][0-9]*$ ]] || die "RETENTION_DAYS must be a positive whole number"
  BACKUP_REMOTE="$(env_value "$BACKUP_CONFIG" BACKUP_REMOTE)"
  BACKUP_REMOTE="${BACKUP_REMOTE%/}"
  [ -n "$BACKUP_REMOTE" ] || die "BACKUP_REMOTE is not set in $BACKUP_CONFIG (an rclone path, or 'none' to keep backups on this server only)"
  BACKUP_PING_URL="$(env_value "$BACKUP_CONFIG" BACKUP_PING_URL)"
  BACKUP_PING_URL="${BACKUP_PING_URL%/}"
  [ -n "$BACKUP_PING_URL" ] || die "BACKUP_PING_URL is not set in $BACKUP_CONFIG (a ping URL, or 'none': the Backup check workflow is the monitor)"
  local rclone_config
  rclone_config="$(env_value "$BACKUP_CONFIG" RCLONE_CONFIG)"
  export RCLONE_CONFIG="${rclone_config:-/etc/myfreeapps-backup.rclone.conf}"
}

use_app() {
  APP="${1:-}"
  [[ "$APP" =~ ^[a-z][a-z0-9_]*$ ]] || die "give an app slug, e.g. myjobhunter"
  APP_DIR="$REPO_ROOT/apps/$APP"
  [ -d "$APP_DIR" ] || die "no such app: $APP_DIR"
  APP_BACKUP_DIR="$BACKUP_ROOT/$APP"
  DB_DIR="$APP_BACKUP_DIR/db"
  FILES_DIR="$APP_BACKUP_DIR/files"
}

# Every app that has a database, from the repo: a postgres service in its compose
# file, unless its app.yaml says `backup: false` (it isn't deployed).
expected_apps() {
  local dir
  for dir in "$REPO_ROOT"/apps/*; do
    grep -qsE '^  postgres:[[:space:]]*$' "$dir/docker-compose.yml" || continue
    if ! grep -qsE '^backup:[[:space:]]*false([[:space:]]|$)' "$dir/app.yaml"; then
      echo "${dir##*/}"
    fi
  done
}

# One backup or restore of an app at a time.
lock_app() {
  mkdir -p "$APP_BACKUP_DIR"
  exec 8> "$APP_BACKUP_DIR/.lock"
  flock -n 8 || die "a backup or restore of $APP is running"
}

# A server that has never backed this app up must not write over backups already
# off the server (a rebuilt server's empty database and bucket would become the
# newest copy). This file says these backups are this server's to continue.
mark_established() { touch "$APP_BACKUP_DIR/.established"; }

# A value as the app's containers see it: compose `environment:` (fed by the
# app's .env) wins over `env_file:` (backend/.env.docker).
app_setting() {
  local value
  value="$(env_value "$APP_DIR/.env" "$1")"
  [ -n "$value" ] || value="$(env_value "$APP_DIR/backend/.env.docker" "$1")"
  echo "$value"
}

# container_of <service>: the id of the app's one running container for it.
container_of() {
  local ids
  ids="$(docker ps -q --filter "label=com.docker.compose.project=$APP" --filter "label=com.docker.compose.service=$1")"
  [ -n "$ids" ] || die "no running '$1' container for $APP"
  [ "$(wc -l <<< "$ids")" -eq 1 ] || die "more than one running '$1' container for $APP"
  echo "$ids"
}

# Run a Postgres client inside the app's database container (same version as the server).
pg() { docker exec -i "$PG_CONTAINER" "$@"; }

# Reads a dump's table of contents: it must be the app's migrated database.
require_app_schema() {
  local contents
  contents="$(pg pg_restore --list < "$1")" || die "the dump does not read back (pg_restore --list)"
  grep -q "TABLE DATA public alembic_version " <<< "$contents" \
    || die "the dump has no migrated schema: is '$APP' the app's database?"
}

# The shared MinIO encrypts at rest, so an object's ETag is not the MD5 of its
# bytes: rclone's hash comparison would reject every file. Transfers with the
# bucket skip it and are verified afterwards by reading both sides.
bucket_transfer() { rclone "$@" --ignore-checksum --metadata; }

# every_file_matches <from> <to> [flags]: each file in <from> is in <to>, byte for byte.
every_file_matches() { rclone check "$@" --one-way --download; }

# Sets FILES_BUCKET and the rclone remote `src:` for the shared MinIO. Empty
# bucket = the app keeps its files with an outside provider (a domain name as its
# endpoint, e.g. Cloudflare R2), so they aren't on this server to back up.
use_file_storage() {
  local endpoint
  endpoint="$(app_setting MINIO_ENDPOINT)"
  # A container name, localhost or an IP address is this server.
  local host="${endpoint#*://}"
  if [[ "${host%%[:/]*}" =~ \.[A-Za-z]{2,}$ ]]; then
    FILES_BUCKET=""
    return 0
  fi
  FILES_BUCKET="$(app_setting MINIO_BUCKET)"
  [ -n "$FILES_BUCKET" ] || die "MINIO_BUCKET is not set for $APP, so its uploaded files can't be found"
  RCLONE_CONFIG_SRC_ACCESS_KEY_ID="$(env_value "$REPO_ROOT/infra/.env" MINIO_ROOT_USER)"
  RCLONE_CONFIG_SRC_SECRET_ACCESS_KEY="$(env_value "$REPO_ROOT/infra/.env" MINIO_ROOT_PASSWORD)"
  [ -n "$RCLONE_CONFIG_SRC_ACCESS_KEY_ID" ] && [ -n "$RCLONE_CONFIG_SRC_SECRET_ACCESS_KEY" ] \
    || die "MINIO_ROOT_USER / MINIO_ROOT_PASSWORD are not set in $REPO_ROOT/infra/.env"
  export RCLONE_CONFIG_SRC_ACCESS_KEY_ID RCLONE_CONFIG_SRC_SECRET_ACCESS_KEY
  export RCLONE_CONFIG_SRC_TYPE=s3 RCLONE_CONFIG_SRC_PROVIDER=Minio
  export RCLONE_CONFIG_SRC_ENDPOINT=http://127.0.0.1:9000
}
