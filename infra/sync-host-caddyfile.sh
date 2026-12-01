#!/usr/bin/env bash
# Sync the SHARED host Caddyfile (infra/Caddyfile) → /etc/caddy/Caddyfile and
# reload host Caddy when it differs. The shared file holds blocks for every app
# (plus the myfreeapps.org landing page) so a deploy of one does not wipe
# another's host-Caddy entry. It also imports the sites managed on the server,
# outside this repo.
#
# Run from the /srv/myfreeapps checkout by deploy-landing.yml only, right after
# it fast-forwards the checkout to a commit that passed Landing CI (which covers
# infra/Caddyfile and this script):
#   sudo bash infra/sync-host-caddyfile.sh
#
# Validates the new config BEFORE installing it, so a broken Caddyfile never
# lands in /etc/caddy (where it would stop host Caddy from starting on reboot).
#
# Host Caddy runs as the service user, not as root, so validate and reload run
# as that user too. As root they would pass on a site file only root can read,
# and host Caddy would then fail to start on the next restart. The new config is
# staged and validated from /etc/caddy, so the checkout needs no permissions for
# that user.
#
# This script's output lands in a PUBLIC GitHub Actions log. Because the config
# imports the server-managed sites, anything caddy prints can name them
# (hostnames, file names, lines from their files). So caddy writes only to a
# root-only log on the server, and a failure prints just the step and exit code.
# Never print that log, the installed config or the sites directory from here.
set -euo pipefail

cd "$(dirname "$0")/.."

# infra/Caddyfile imports *.caddy from here. Created if missing; nothing in it is
# ever written or deleted.
SITES_DIR=/etc/caddy/sites.d
INSTALLED=/etc/caddy/Caddyfile
# Overwritten by each run that calls caddy.
LOG=/var/log/myfreeapps-caddy-sync.log
# The user host Caddy's service runs as.
CADDY_USER=caddy

fail() {
  echo "::error::$*" >&2
}

# From /, so the user needs no access to the checkout the script runs in.
as_caddy() {
  (cd / && runuser -u "$CADDY_USER" -- "$@")
}

run_caddy() {
  local status=0
  as_caddy caddy "$@" >> "$LOG" 2>&1 || status=$?
  return "$status"
}

if [ ! -d "$SITES_DIR" ]; then
  # An explicit mode: under a strict umask host Caddy couldn't read the directory.
  install -d -m 755 "$SITES_DIR"
fi

if diff -q infra/Caddyfile "$INSTALLED" > /dev/null 2>&1; then
  echo "Host Caddyfile already up to date"
  exit 0
fi

echo "Host Caddyfile differs from repo — updating"
install -m 600 /dev/null "$LOG"

if ! as_caddy true >> "$LOG" 2>&1; then
  fail "Cannot run commands as the '$CADDY_USER' service user (runuser failed, or the user is missing). Nothing was changed."
  exit 1
fi
if ! as_caddy test -r "$SITES_DIR" -a -x "$SITES_DIR" >> "$LOG" 2>&1; then
  fail "The '$CADDY_USER' service user cannot read and enter $SITES_DIR, so host Caddy could not load the server-managed sites. Nothing was changed. On the server, make that directory and its parents readable and searchable by that user (mode 755)."
  exit 1
fi

# Staged next to the installed file, so the final move is an atomic rename.
NEXT="$(mktemp "$INSTALLED.XXXXXX")"
PREVIOUS=""
trap 'rm -f "$NEXT" "$PREVIOUS"' EXIT
cp infra/Caddyfile "$NEXT"
chmod 644 "$NEXT"

status=0
run_caddy validate --config "$NEXT" --adapter caddyfile || status=$?
if [ "$status" -ne 0 ]; then
  fail "caddy validate failed with exit code $status. A server-managed site file may be the cause, for example one the '$CADDY_USER' user can't read. Nothing was installed. Its output is withheld from this public log: on the server, run 'sudo cat $LOG'."
  exit "$status"
fi

if [ -f "$INSTALLED" ]; then
  PREVIOUS="$(mktemp "$INSTALLED.XXXXXX")"
  cp -p "$INSTALLED" "$PREVIOUS"
fi
mv -f "$NEXT" "$INSTALLED"

status=0
run_caddy reload --config "$INSTALLED" --adapter caddyfile || status=$?
if [ "$status" -ne 0 ]; then
  # Host Caddy keeps running the old config. Put the old file back, so a re-run
  # tries again instead of reporting "already up to date".
  if [ -n "$PREVIOUS" ]; then
    mv -f "$PREVIOUS" "$INSTALLED"
    PREVIOUS=""
    echo "Restored the previous host Caddyfile" >&2
  else
    rm -f "$INSTALLED"
    echo "Removed the new host Caddyfile; there was no previous one" >&2
  fi
  fail "caddy reload failed with exit code $status. A server-managed site file may be the cause, and host Caddy may not start on restart until it is fixed: URGENT, check the server now. Its output is withheld from this public log: on the server, run 'sudo cat $LOG'."
  exit "$status"
fi
echo "Host Caddy reloaded with new config"
