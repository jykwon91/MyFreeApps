#!/usr/bin/env bash
# Turn on daily backups. Idempotent. Run as root from the /srv/myfreeapps
# checkout, after filling /etc/myfreeapps-backup.env:
#   sudo bash infra/backup/install.sh              every app with a database
#   sudo bash infra/backup/install.sh myjobhunter  only the apps named
#
# Each app's first backup runs now; its timer is enabled only if that succeeds.
# One app's failure doesn't stop the others.
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

[ "$(id -u)" -eq 0 ] || die "run as root"
[ "$REPO_ROOT" = /srv/myfreeapps ] || die "the systemd units run from /srv/myfreeapps, not $REPO_ROOT"
for tool in docker rclone curl flock; do
  command -v "$tool" > /dev/null || die "$tool is not installed"
done
load_config
if [ "$#" -eq 0 ]; then
  mapfile -t expected < <(expected_apps)
  [ "${#expected[@]}" -gt 0 ] || die "no apps with a database under $REPO_ROOT/apps"
  set -- "${expected[@]}"
fi
for app in "$@"; do
  use_app "$app"
done

install -m 644 "$BACKUP_LIB_DIR/myfreeapps-backup@.service" "$BACKUP_LIB_DIR/myfreeapps-backup@.timer" /etc/systemd/system/
systemctl daemon-reload

# MyBookkeeper's cron from before it ran in containers. It has written only empty
# files since the old compose file went away. Moved, not deleted: cron no longer
# reads it, and nothing it wrote is touched.
retire_legacy_mybookkeeper_cron() {
  local cron=/etc/cron.d/mybookkeeper-backup
  [ -f "$cron" ] || return 0
  mv "$cron" "$APP_BACKUP_DIR/retired-legacy-cron"
  log "retired $cron (kept as $APP_BACKUP_DIR/retired-legacy-cron)"
}

failed=()
for app in "$@"; do
  use_app "$app"
  log "first backup of $app..."
  if ! systemctl start "myfreeapps-backup@$app.service"; then
    warn "backup of $app failed, timer not enabled: journalctl -u myfreeapps-backup@$app -n 50"
    failed+=("$app")
    continue
  fi
  systemctl enable --now "myfreeapps-backup@$app.timer"
  log "$app: daily backups on"
  # Only once its replacement has made a good backup.
  if [ "$app" = mybookkeeper ]; then
    retire_legacy_mybookkeeper_cron
  fi
done
[ "${#failed[@]}" -eq 0 ] || die "daily backups are NOT on for: ${failed[*]}"
