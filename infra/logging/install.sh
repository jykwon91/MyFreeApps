#!/usr/bin/env bash
# First-time setup of log search on the server, and token rotation. Idempotent.
# Run as root from the /srv/myfreeapps checkout:
#   sudo bash infra/logging/install.sh
#   sudo bash infra/logging/install.sh --rotate    replace the query token
#
# It makes the token (in a root-only file, never printed), gives it to host
# Caddy through a systemd drop-in, restarts Caddy if that changed, starts the
# stack and checks the route.
set -euo pipefail

die() { echo "error: $*" >&2; exit 1; }

# Overridable for scripts/tests only.
export LOGS_TOKEN_FILE="${LOGS_TOKEN_FILE:-/etc/caddy/myfreeapps-logs.env}"
TOKEN_FILE="$LOGS_TOKEN_FILE"
DROPIN_DIR="${LOGS_DROPIN_DIR:-/etc/systemd/system/caddy.service.d}"
DROPIN="$DROPIN_DIR/myfreeapps-logs.conf"

rotate=false
case "${1:-}" in
  "") ;;
  --rotate) rotate=true ;;
  *) die "usage: install.sh [--rotate]" ;;
esac

[ "$(id -u)" -eq 0 ] || die "run as root"
for tool in docker openssl curl systemctl caddy; do
  command -v "$tool" > /dev/null || die "$tool is not installed"
done
docker compose version > /dev/null || die "docker compose is not installed"
cd "$(dirname "${BASH_SOURCE[0]}")"

new_token=false
if [ "$rotate" = true ] || [ ! -s "$TOKEN_FILE" ]; then
  (
    umask 077
    printf 'LOGS_QUERY_TOKEN=%s\n' "$(openssl rand -hex 32)" > "$TOKEN_FILE"
  )
  new_token=true
  echo "A new query token is in $TOKEN_FILE"
fi
chown root:root "$TOKEN_FILE"
chmod 600 "$TOKEN_FILE"

unit="$(systemctl show -p FragmentPath --value caddy)"
[ -f "$unit" ] || die "no caddy systemd unit found"
for other in $(systemctl show -p DropInPaths --value caddy); do
  if [ "$other" != "$DROPIN" ] && grep -q '^ExecStart=' "$other"; then
    die "$other also sets ExecStart. Remove --environ from it, add 'EnvironmentFile=-$TOKEN_FILE' by hand (README.md)."
  fi
done

next="$(mktemp)"
trap 'rm -f "$next"' EXIT
{
  echo "# Written by /srv/myfreeapps/infra/logging/install.sh"
  echo "[Service]"
  # Optional ("-"): a missing file must not stop every site. The route 404s without a token.
  echo "EnvironmentFile=-$TOKEN_FILE"
  # The packaged unit runs `caddy run --environ`, which writes every variable,
  # the token included, to the journal at each start.
  start="$(grep '^ExecStart=' "$unit" | tail -n 1)"
  case "$start" in
    *" --environ"*)
      echo "ExecStart="
      echo "${start/ --environ/}"
      ;;
  esac
} > "$next"

if [ "$new_token" = true ] || ! cmp -s "$next" "$DROPIN"; then
  install -d -m 755 "$DROPIN_DIR"
  install -m 644 "$next" "$DROPIN"
  systemctl daemon-reload
  echo "Restarting host Caddy (every site is unreachable for a moment)"
  systemctl restart caddy
fi
systemctl is-active --quiet caddy || die "caddy is not running: journalctl -u caddy -n 50"

bash deploy.sh

# --resolve pins the request to this box. The token is read from the file by
# curl's own -H @, so it is never an argument that `ps` could show.
status() {
  curl -s -o /dev/null -w '%{http_code}' --max-time 20 --resolve myfreeapps.org:443:127.0.0.1 \
    "$@" --data-urlencode 'query=_time:1m' --data-urlencode 'limit=1' https://myfreeapps.org/select/logsql/query
}
without="$(status)" || die "myfreeapps.org did not answer"
[ "$without" = 404 ] || die "a request with no token got $without, not 404"
with="$(status -H @<(sed -n 's/^LOGS_QUERY_TOKEN=/Authorization: Bearer /p' "$TOKEN_FILE"))" || die "myfreeapps.org did not answer"
[ "$with" = 200 ] || die "a request with the token got $with, not 200. Is infra/Caddyfile deployed (Deploy landing page)?"
echo "Log search is up: 200 with the token, 404 without. Next: copy the token to your PC (README.md)."
