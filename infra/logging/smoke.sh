#!/usr/bin/env bash
# CI only (ci-landing.yml): start the real stack on a throwaway Docker host and
# check what can only be checked there. It leaves containers and data behind.
set -euo pipefail

[ "${CI:-}" = true ] || { echo "smoke.sh is for CI: it leaves test containers and log lines behind" >&2; exit 2; }
cd "$(dirname "${BASH_SOURCE[0]}")"

fail() { echo "::error::$*" >&2; exit 1; }
# deploy.sh takes any existing file here to mean "installed".
LOGS_TOKEN_FILE="$(mktemp)"
DOCKER_GID="$(stat -c %g /var/run/docker.sock)"
VECTOR_CONFIG_SHA="$(sha256sum vector.yaml | cut -d ' ' -f 1)"
export LOGS_TOKEN_FILE DOCKER_GID VECTOR_CONFIG_SHA
trap 'status=$?; if [ "$status" -ne 0 ]; then docker compose ps -a; docker compose logs --tail 60; fi' EXIT

echo "--- scrub tests on the pinned Vector image"
docker compose run --rm --no-deps -v "$PWD/vector.test.yaml:/etc/vector/vector.test.yaml:ro" \
  vector test /etc/vector/vector.yaml /etc/vector/vector.test.yaml

echo "--- start, as a deploy does (includes check.sh)"
bash deploy.sh

IMAGE="$(sed -n 's/^ *image: \(timberio\/vector:.*\)$/\1/p' docker-compose.yml)"
emit() { # name project line
  docker run -d --name "$1" --network none \
    --label "com.docker.compose.project=$2" --label com.docker.compose.service=api \
    --entrypoint sh "$IMAGE" -c "while true; do echo '$3'; sleep 2; done" > /dev/null
}
query() { curl -fsS --max-time 10 http://127.0.0.1:9428/select/logsql/query --data-urlencode "query=$1" --data-urlencode limit=20; }

echo "--- secrets are scrubbed and other compose projects are not collected"
# The unlisted one starts first, so by the time the other line arrives it would have too.
emit smoke-other someone-else "unlisted-line"
emit smoke-app mybookkeeper "ERROR password=hunter2 for jane@corp.example.org"
deadline=$((SECONDS + 60))
stored=""
while [[ "$stored" != *'password=[redacted] for [email]'* ]]; do
  [ "$SECONDS" -lt "$deadline" ] || fail "the scrubbed line never arrived: $stored"
  sleep 2
  stored="$(query '_time:5m container:="smoke-app"')"
done
[[ "$stored" != *hunter2* && "$stored" != *jane@* ]] || fail "a secret was stored"
[ -z "$(query '_time:5m app:="someone-else" or "unlisted-line"')" ] || fail "an unlisted project's logs were stored"

echo "--- a private key printed over several lines is stored as one redacted entry"
body="$(printf 'Q%.0s' $(seq 64))"
emit smoke-pem mybookkeeper "-----BEGIN PRIVATE KEY-----
$body
shortTail==
-----END PRIVATE KEY-----"
deadline=$((SECONDS + 60))
stored=""
while [[ "$stored" != *'[private-key]'* ]]; do
  [ "$SECONDS" -lt "$deadline" ] || fail "the key block never arrived redacted"
  sleep 2
  stored="$(query '_time:5m container:="smoke-pem"')"
done
[[ "$stored" != *QQQQ* && "$stored" != *shortTail* ]] || fail "part of a private key was stored"

echo "--- the socket proxy allows only what docker_logs needs"
api="http://socket-proxy:2375"
id="$(docker inspect -f '{{.Id}}' smoke-app)"
from_vector() { docker compose exec -T vector wget -q -T 5 -O /dev/null "$@"; }
from_vector "$api/containers/json" || fail "listing containers is refused"
from_vector "$api/containers/$id/json" || fail "inspecting a container is refused"
for path in images/json info version volumes "containers/$id/export" "containers/$id/archive?path=/etc"; do
  if from_vector "$api/$path"; then fail "GET $path is allowed"; fi
done
if from_vector --post-data= "$api/containers/$id/stop"; then fail "POST stop is allowed"; fi
[ "$(docker inspect -f '{{.State.Running}}' smoke-app)" = true ] || fail "the test container was stopped"
if docker run --rm --network myfreeapps-logging_socket --entrypoint wget "$IMAGE" -q -T 5 -O /dev/null "$api/containers/json"; then
  fail "a container other than vector can use the proxy"
fi

echo "--- the Caddy route and logs.py, against this VictoriaLogs"
cd ../..
LOG_SEARCH_VLOGS_URL=http://127.0.0.1:9428 LOG_SEARCH_REQUIRE_TOOLS=1 \
  python -m pytest scripts/tests/test_logs_cli.py scripts/tests/test_log_search_route.py -q
