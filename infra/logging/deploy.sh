#!/usr/bin/env bash
# Start or update the log stack, then prove a line gets through it. Run as root.
# deploy-landing.yml runs this after moving the server's checkout; on a server
# where install.sh has never run it does nothing.
#
# The output can land in a PUBLIC GitHub Actions log: never print log contents.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"
TOKEN_FILE="${LOGS_TOKEN_FILE:-/etc/caddy/myfreeapps-logs.env}"

if [ ! -f "$TOKEN_FILE" ]; then
  echo "Log search is not installed on this server; nothing to do (infra/logging/README.md)"
  exit 0
fi

DOCKER_GID="$(stat -c %g /var/run/docker.sock)"
VECTOR_CONFIG_SHA="$(sha256sum vector.yaml | cut -d ' ' -f 1)"
export DOCKER_GID VECTOR_CONFIG_SHA

docker compose up -d --remove-orphans --wait --wait-timeout 180
bash check.sh
