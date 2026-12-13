#!/usr/bin/env bash
# Turn on daily backups for one or more apps. Idempotent. Run as root from the
# /srv/myfreeapps checkout, after filling /etc/myfreeapps-backup.env:
#   sudo bash infra/backup/install.sh myjobhunter mybookkeeper
#
# Each app's first backup runs now; its timer is enabled only if that succeeds.
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

[ "$(id -u)" -eq 0 ] || die "run as root"
[ "$#" -gt 0 ] || die "usage: install.sh <app> [<app>...]"
[ "$REPO_ROOT" = /srv/myfreeapps ] || die "the systemd units run from /srv/myfreeapps, not $REPO_ROOT"
for tool in docker rclone curl flock; do
  command -v "$tool" > /dev/null || die "$tool is not installed"
done
load_config
for app in "$@"; do
  use_app "$app"
done

install -m 644 "$BACKUP_LIB_DIR/myfreeapps-backup@.service" "$BACKUP_LIB_DIR/myfreeapps-backup@.timer" /etc/systemd/system/
systemctl daemon-reload

for app in "$@"; do
  log "first backup of $app..."
  systemctl start "myfreeapps-backup@$app.service" \
    || die "backup of $app failed, timer not enabled: journalctl -u myfreeapps-backup@$app -n 50"
  systemctl enable --now "myfreeapps-backup@$app.timer"
  log "$app: daily backups on"
done
