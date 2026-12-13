#!/usr/bin/env bash
# Does every app have a recent backup that reads back? Changes nothing.
# Run as root by .github/workflows/backup-check.yml, or by hand:
#   sudo bash infra/backup/check.sh [<app>...]    (no apps = expected_apps)
#
# One `OK <app>: ...` or `FAIL <app>: ...` line per app on stdout. The workflow
# copies those lines into a public log and issue, so they never carry data from
# the server beyond ages and sizes.
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

# The timer runs daily at 09:00 UTC with up to 15 minutes' delay.
MAX_AGE_HOURS=26
# A dump of a migrated database is far bigger; an empty gzip file is 20 bytes.
MIN_DUMP_BYTES=1024

# Prints what is good about the app's backup, or dies with what is wrong.
check_app() {
  load_config
  use_app "$1"
  systemctl is-enabled --quiet "myfreeapps-backup@$APP.timer" \
    || die "daily backups were never turned on (infra/backup/install.sh)"

  local dumps=("$DB_DIR/${APP}_"*.dump) dump stamp taken age size result
  [ -e "${dumps[0]}" ] || die "there is no backup at all"
  dump="${dumps[${#dumps[@]} - 1]}"
  # The time in the name, which a copy or a restore of the file can't change.
  stamp="${dump##*/"${APP}"_}"
  [[ "$stamp" =~ ^([0-9]{4})([0-9]{2})([0-9]{2})_([0-9]{2})([0-9]{2})([0-9]{2})\.dump$ ]] \
    || die "the newest backup's name has no timestamp"
  taken="$(date -u -d "${BASH_REMATCH[1]}-${BASH_REMATCH[2]}-${BASH_REMATCH[3]} ${BASH_REMATCH[4]}:${BASH_REMATCH[5]}:${BASH_REMATCH[6]}" +%s)"
  age=$(($(date -u +%s) - taken))
  ((age <= MAX_AGE_HOURS * 3600)) \
    || die "the newest backup is $((age / 3600))h old (limit ${MAX_AGE_HOURS}h)"
  size="$(wc -c < "$dump")"
  ((size >= MIN_DUMP_BYTES)) || die "the newest backup is only $((size)) bytes"
  PG_CONTAINER="$(container_of postgres)"
  # Its errors can quote the file: keep them out of the public report.
  # A subshell, so that its `die` comes back here.
  (require_app_schema "$dump") 2> /dev/null \
    || die "the newest backup does not read back as the app's database (pg_restore --list)"

  result="$(systemctl show --property=Result --value "myfreeapps-backup@$APP.service")"
  [ "$result" = success ] || die "the last backup run failed ($result)"
  echo "backup is $((age / 3600))h old and reads back"
}

apps=("$@")
if [ "${#apps[@]}" -eq 0 ]; then
  mapfile -t apps < <(expected_apps)
fi
[ "${#apps[@]}" -gt 0 ] || die "no apps to check"

failed=0
for app in "${apps[@]}"; do
  # Not `if ...`: that would switch `set -e` off inside check_app.
  set +e
  verdict="$(set -e; check_app "$app" 2>&1)"
  status=$?
  set -e
  if [ "$status" -eq 0 ]; then
    echo "OK $app: $verdict"
  else
    failed=$((failed + 1))
    verdict="${verdict##*ERROR: }"
    echo "FAIL $app: ${verdict:-the check stopped with exit $status}"
  fi
done
[ "$failed" -eq 0 ] || die "$failed of ${#apps[@]} apps have no good backup"
