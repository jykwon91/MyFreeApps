#!/usr/bin/env bash
# Prove the whole path: a container prints a line, and the line can be queried.
# Prints pass or fail only, never what a query returned.
set -euo pipefail

VLOGS="http://127.0.0.1:9428"
# Already on the server (the stack runs it), and it has a shell.
IMAGE="$(sed -n 's/^ *image: \(timberio\/vector:.*\)$/\1/p' "$(dirname "${BASH_SOURCE[0]}")/docker-compose.yml")"
ID="log-search-canary-$(od -An -N8 -tx1 /dev/urandom | tr -d ' \n')"

cleanup() { docker rm -f "$ID" > /dev/null 2>&1 || true; }
trap cleanup EXIT

# Repeats the line: Vector only sees what is printed after it started.
docker run -d --name "$ID" --network none \
  --label com.docker.compose.project=myfreeapps-logging \
  --label com.docker.compose.service=canary \
  --entrypoint sh "$IMAGE" -c "while true; do echo $ID; sleep 2; done" > /dev/null

deadline=$((SECONDS + 90))
found=""
while [[ "$found" != *"$ID"* ]]; do
  if [ "$SECONDS" -ge "$deadline" ]; then
    echo "::error::A test line never reached VictoriaLogs. On the server: docker compose -p myfreeapps-logging logs --tail 50" >&2
    exit 1
  fi
  sleep 2
  found="$(curl -s --max-time 10 "$VLOGS/select/logsql/query" \
    --data-urlencode "query=_time:5m service:=canary \"$ID\"" --data-urlencode "limit=1" || true)"
done
echo "Log search: a test line was collected and can be queried"
