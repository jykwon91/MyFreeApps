#!/usr/bin/env bash
# Back up one app's database and uploaded files. Run as root by
# myfreeapps-backup@<app>.timer, or by hand:
#   sudo bash infra/backup/backup.sh <app>
#
# A run counts as good only when the dump reads back completely, and the
# off-server copy matches it. The Backup check workflow (check.sh) notices a run
# that failed or never happened. Unless BACKUP_PING_URL is `none`, each run also
# reports its start, success and failure there.
# Old backups are pruned only after a good run. See README.md.
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

load_config
use_app "${1:-}"
lock_app
mkdir -p "$DB_DIR"

# ping <suffix>: "" success, /start, /fail.
ping_monitor() {
  [ "$BACKUP_PING_URL" != none ] || return 0
  curl -fsS -m 30 --retry 3 -o /dev/null "$BACKUP_PING_URL/$APP-backup$1?create=1"
}

PARTIAL=""
finish() {
  local status=$?
  [ -z "$PARTIAL" ] || rm -f "$PARTIAL"
  if [ "$status" -ne 0 ]; then
    echo "ERROR: backup of $APP FAILED (exit $status)" >&2
    ping_monitor /fail || warn "could not report the failure to the monitor"
  fi
}
trap finish EXIT
ping_monitor /start || warn "could not report the start to the monitor"

STAMP="$(date -u +%Y%m%d_%H%M%S)"

if [ "$BACKUP_REMOTE" != none ] && [ ! -e "$APP_BACKUP_DIR/.established" ]; then
  rclone mkdir "$BACKUP_REMOTE/$APP/db"
  ALREADY_THERE="$(rclone lsf --files-only "$BACKUP_REMOTE/$APP/db")"
  [ -z "$ALREADY_THERE" ] \
    || die "$BACKUP_REMOTE/$APP holds backups this server did not make. Restore from them first (README.md, 'The server is gone')."
  mark_established
fi

# 1. Database
PG_CONTAINER="$(container_of postgres)"
DUMP_NAME="${APP}_${STAMP}.dump"
PARTIAL="$DB_DIR/$DUMP_NAME.partial"
pg pg_dump -U "$APP" -d "$APP" --format=custom > "$PARTIAL"
# Reads and decompresses every block: a truncated or damaged dump fails here.
pg pg_restore --file=/dev/null < "$PARTIAL" || die "the dump does not read back"
require_app_schema "$PARTIAL"
mv "$PARTIAL" "$DB_DIR/$DUMP_NAME"
PARTIAL=""
log "database: $DB_DIR/$DUMP_NAME ($(du -h "$DB_DIR/$DUMP_NAME" | cut -f1))"

# 2. Uploaded files: a mirror of the bucket, with whatever changed or was deleted
# since the last run moved into history/<this run>.
use_file_storage
if [ -n "$FILES_BUCKET" ]; then
  mkdir -p "$FILES_DIR/current" "$FILES_DIR/history"
  SOURCE_LIST="$(rclone lsf -R --files-only "src:$FILES_BUCKET")"
  if [ -z "$SOURCE_LIST" ] && [ -n "$(find "$FILES_DIR/current" -type f -print -quit)" ]; then
    die "bucket $FILES_BUCKET is empty but the last backup had files; not mirroring that. If it is expected, move $FILES_DIR/current aside."
  fi
  bucket_transfer sync "src:$FILES_BUCKET" "$FILES_DIR/current" --backup-dir "$FILES_DIR/history/$STAMP"
  every_file_matches "$FILES_DIR/current" "src:$FILES_BUCKET"
  log "files: $FILES_DIR/current (bucket $FILES_BUCKET)"
else
  warn "$APP stores its files with an outside provider; only the database is backed up"
fi

# 3. Off-server copy
if [ "$BACKUP_REMOTE" = none ]; then
  warn "BACKUP_REMOTE=none: these backups exist only on this server and die with it"
else
  REMOTE="$BACKUP_REMOTE/$APP"
  rclone copy "$DB_DIR" "$REMOTE/db" --include "$DUMP_NAME"
  rclone check "$DB_DIR" "$REMOTE/db" --include "$DUMP_NAME" --one-way --download
  if [ -n "$FILES_BUCKET" ]; then
    rclone mkdir "$REMOTE/files/current"
    rclone mkdir "$REMOTE/files/history"
    rclone sync --metadata "$FILES_DIR/current" "$REMOTE/files/current" --backup-dir "$REMOTE/files/history/$STAMP"
  fi
  log "off-server copy: $REMOTE"
fi

# 4. Retention. By the timestamp in the name, not the file's modified time: a
# file moved into history keeps the time it was uploaded.
CUTOFF="$(date -u -d "$RETENTION_DAYS days ago" +%Y%m%d_%H%M%S)"
# A dump is <app>_<stamp>.dump and a history folder is <stamp>. Read it from the
# end: digits in the app's name can look like a timestamp.
expired() {
  [[ "$1" =~ ([0-9]{8}_[0-9]{6})(\.dump)?$ ]] && [[ "${BASH_REMATCH[1]}" < "$CUTOFF" ]]
}

for path in "$DB_DIR/${APP}_"*.dump "$FILES_DIR/history/"*; do
  [ -e "$path" ] || continue
  if expired "${path##*/}"; then
    rm -rf -- "$path"
  fi
done

if [ "$BACKUP_REMOTE" != none ]; then
  REMOTE_DUMPS="$(rclone lsf --files-only "$REMOTE/db")"
  for name in $REMOTE_DUMPS; do
    if expired "$name"; then
      rclone deletefile "$REMOTE/db/$name"
    fi
  done
  if [ -n "$FILES_BUCKET" ]; then
    REMOTE_HISTORY="$(rclone lsf --dirs-only "$REMOTE/files/history")"
    for name in $REMOTE_HISTORY; do
      name="${name%/}" # lsf lists folders as "<name>/"
      if expired "$name"; then
        rclone purge "$REMOTE/files/history/$name"
      fi
    done
  fi
fi

ping_monitor "" || die "the backup is good but the monitor could not be told"
log "backup of $APP succeeded"
