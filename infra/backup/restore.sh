#!/usr/bin/env bash
# Restore one app from its backups. Run as root:
#   sudo bash infra/backup/restore.sh <app> list
#   sudo bash infra/backup/restore.sh <app> drill [dump]     proves a dump restores; changes nothing
#   sudo bash infra/backup/restore.sh <app> replace <dump>   the app's data becomes the dump's
#   sudo bash infra/backup/restore.sh <app> files            puts back the files the bucket lacks
#
# `replace` never drops the live database: it restores beside it, then renames.
# The old one stays as <app>_before_restore_<time> until you remove it.
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

usage() { die "usage: restore.sh <app> list | drill [dump] | replace <dump> | files"; }

load_config
use_app "${1:-}"
COMMAND="${2:-}"
STAMP="$(date -u +%Y%m%d_%H%M%S)"

latest_dump() {
  local dumps=("$DB_DIR/${APP}_"*.dump)
  [ -e "${dumps[0]}" ] || die "no dumps in $DB_DIR"
  echo "${dumps[${#dumps[@]} - 1]}"
}

# restore_into <database> <dump>: a new database holding the dump.
restore_into() {
  pg createdb -U "$APP" "$1"
  pg pg_restore -U "$APP" -d "$1" --exit-on-error < "$2"
}

query() { pg psql -U "$APP" -d "$1" -v ON_ERROR_STOP=1 -At -c "$2"; }

drill() {
  local dump="${1:-}" scratch="${APP}_drill_${STAMP}" version tables
  [ -n "$dump" ] || dump="$(latest_dump)"
  [ -f "$dump" ] || die "no such dump: $dump"
  PG_CONTAINER="$(container_of postgres)"
  # Only ever the database this run created.
  trap 'pg dropdb -U "$APP" --if-exists "'"$scratch"'"' EXIT
  restore_into "$scratch" "$dump"
  version="$(query "$scratch" "SELECT version_num FROM alembic_version")"
  tables="$(query "$scratch" "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'")"
  log "drill passed: $dump restores (${tables//$'\r'/} tables, migration ${version//$'\r'/})"
}

# Every running container of the app except its database and its web server.
writer_containers() {
  docker ps --filter "label=com.docker.compose.project=$APP" \
    --format '{{.Label "com.docker.compose.service"}} {{.ID}}' \
    | awk '$1 != "postgres" && $1 != "caddy" { print $2 }'
}

replace() {
  local dump="${1:-}" incoming="${APP}_restore_${STAMP}" previous="${APP}_before_restore_${STAMP}" answer writers api image
  [ -n "$dump" ] || usage
  [ -f "$dump" ] || die "no such dump: $dump"
  lock_app
  # Keep deploys off while containers are stopped. Opened for reading, and never
  # created: the deploy user must stay its owner.
  if [ -e /tmp/myfreeapps-deploy.lock ]; then
    exec 9< /tmp/myfreeapps-deploy.lock
    flock -w 900 9 || die "a deploy is holding the deploy lock; try again after it"
  fi
  PG_CONTAINER="$(container_of postgres)"
  api="$(container_of api)"
  image="$(docker inspect --format '{{.Config.Image}}' "$api")"
  log "This replaces the data of $APP with $dump. Everything written since that dump leaves the app."
  read -rp "Type the app name to continue: " answer
  [ "$answer" = "$APP" ] || die "not confirmed; nothing changed"

  restore_into "$incoming" "$dump"
  # A dump from before a deploy is behind the running code. Migrate it while it
  # is still beside the live database, so a failure changes nothing.
  # Through the migrate service, so with its credentials, on the image the api is
  # running. --entrypoint: most images' own would first migrate the live database.
  IMAGE_TAG="${image##*:}" docker compose --project-directory "$APP_DIR" -f "$APP_DIR/docker-compose.yml" \
    run --rm --no-deps --pull never -T --entrypoint sh migrate \
    -c 'DATABASE_URL="${DATABASE_URL%/*}/$1" exec alembic upgrade head' sh "$incoming" \
    || die "the dump did not migrate; the live data is unchanged (the copy is in $incoming)"

  writers="$(writer_containers)"
  # shellcheck disable=SC2086
  trap 'docker start '"$(echo $writers)"' > /dev/null' EXIT
  # shellcheck disable=SC2086
  docker stop $writers > /dev/null
  query postgres "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$APP' AND pid <> pg_backend_pid()" > /dev/null
  # One statement list is one transaction: both renames happen, or neither.
  query postgres "ALTER DATABASE $APP RENAME TO $previous; ALTER DATABASE $incoming RENAME TO $APP;" > /dev/null
  # shellcheck disable=SC2086
  docker start $writers > /dev/null
  trap - EXIT
  use_file_storage
  # With files on this server, `files` marks it: until then the bucket may be empty.
  [ -n "$FILES_BUCKET" ] || mark_established
  log "restored. The previous data is in the database $previous."
}

restore_files() {
  use_file_storage
  [ -n "$FILES_BUCKET" ] || die "$APP stores its files with an outside provider"
  [ -d "$FILES_DIR/current" ] || die "no mirrored files in $FILES_DIR/current"
  lock_app
  local mirrored present missing
  mirrored="$(rclone lsf -R --files-only "$FILES_DIR/current")"
  present="$(rclone lsf -R --files-only "src:$FILES_BUCKET")"
  # Only what the bucket lacks: an object that exists may be newer than the mirror.
  missing="$APP_BACKUP_DIR/.missing"
  LC_ALL=C comm -23 <(LC_ALL=C sort <<< "$mirrored") <(LC_ALL=C sort <<< "$present") | sed '/^$/d' > "$missing"
  if [ -s "$missing" ]; then
    bucket_transfer copy "$FILES_DIR/current" "src:$FILES_BUCKET" --files-from-raw "$missing"
    every_file_matches "$FILES_DIR/current" "src:$FILES_BUCKET" --files-from-raw "$missing"
  fi
  log "put $(wc -l < "$missing") missing files back in bucket $FILES_BUCKET. Files deleted before the last backup are under $FILES_DIR/history."
  rm -f "$missing"
  mark_established
}

case "$COMMAND" in
  list) ls -lh "$DB_DIR" ;;
  drill) drill "${3:-}" ;;
  replace) replace "${3:-}" ;;
  files) restore_files ;;
  *) usage ;;
esac
