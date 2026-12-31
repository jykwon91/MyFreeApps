#!/usr/bin/env bash
# Give an app its own MinIO access key on the shared infra stack, limited to the
# app's own bucket, and wire it into the app's env file.
#
# Usage:
#   sudo bash infra/bootstrap-app-minio.sh <app-slug>             # first key
#   sudo bash infra/bootstrap-app-minio.sh <app-slug> --scope     # limit the key it has
#   sudo bash infra/bootstrap-app-minio.sh <app-slug> --rotate    # replace the key it has
#   sudo bash infra/bootstrap-app-minio.sh <app-slug> --rollback  # remove the key it has
#
# The app must already have apps/<slug>/backend/.env.docker, with MINIO_BUCKET set.
#
# --scope changes what the app's current key may do and nothing else: same key, no
# env change, no restart. Safe to repeat; run it after changing infra/minio/app-policy.sh.
#
# A new key (first run or --rotate) is written to the env file the app's containers
# read it from, and the app's containers are recreated on the image they run now.
# The old key is removed only after that, so files stay reachable throughout.
#
# --rollback removes the key from MinIO and the env file. Stored files are NOT
# touched; drop the bucket separately if that is what you want.
set -euo pipefail

INFRA_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="${REPO_ROOT:-$(cd "$INFRA_DIR/.." && pwd)}"
# shellcheck source=minio/app-policy.sh
source "$INFRA_DIR/minio/app-policy.sh"

MINIO_CONTAINER=myfreeapps-minio
PUBLIC_ENDPOINT=https://storage.myfreeapps.org
DEFAULT_SHARED_BUCKET=myfreeapps-shared

say() { printf '%s\n' "$*"; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

MODE=create
APP_SLUG=""
for arg in "$@"; do
  case "$arg" in
    --rotate|--rollback|--scope)
      [ "$MODE" = create ] || die "use one of --scope, --rotate and --rollback"
      MODE="${arg#--}" ;;
    -h|--help) sed -n '2,/^set -euo/p' "$0" | sed -e '$d' -e 's/^# \{0,1\}//'; exit 0 ;;
    -*) die "unknown option: $arg" ;;
    *) [ -z "$APP_SLUG" ] || die "extra argument: $arg"; APP_SLUG="$arg" ;;
  esac
done
[[ "$APP_SLUG" =~ ^[a-z][a-z0-9_]*$ ]] || die "usage: sudo bash $0 <app-slug> [--scope | --rotate | --rollback]"

APP_DIR="$REPO_ROOT/apps/$APP_SLUG"
APP_COMPOSE="$APP_DIR/docker-compose.yml"
INFRA_ENV="$REPO_ROOT/infra/.env"
for file in "$APP_COMPOSE" "$APP_DIR/backend/.env.docker" "$INFRA_ENV"; do
  [ -f "$file" ] || die "missing: $file"
done

# env_value <file> <KEY>: read literally, never sourced (values hold `$`).
env_value() {
  [ -f "$1" ] || return 0
  sed -n "s/^$2=//p" "$1" | tail -n 1 | tr -d '\r' | sed -e 's/^"\(.*\)"$/\1/' -e "s/^'\(.*\)'\$/\1/"
}

# A compose file that sets MINIO_ACCESS_KEY under `environment:` takes it from the
# app's .env, and that wins over backend/.env.docker. Writing a new key to the other
# file would change nothing.
if grep -qE '^ +MINIO_ACCESS_KEY:' "$APP_COMPOSE"; then
  APP_ENV_FILE="$APP_DIR/.env"
else
  APP_ENV_FILE="$APP_DIR/backend/.env.docker"
fi

# A deploy running at the same time could start containers on the key removed here.
# Opened for reading, and never created: the deploy user must stay its owner.
DEPLOY_LOCK=/tmp/myfreeapps-deploy.lock
if [ "$MODE" != scope ] && [ -e "$DEPLOY_LOCK" ]; then
  exec 9< "$DEPLOY_LOCK"
  flock -w 900 9 || die "a deploy is holding the deploy lock; try again after it"
fi

docker ps --format '{{.Names}}' | grep -qx "$MINIO_CONTAINER" \
  || die "$MINIO_CONTAINER is not running: docker compose -f infra/docker-compose.yml up -d"

ROOT_USER="$(env_value "$INFRA_ENV" MINIO_ROOT_USER)"
ROOT_PASS="$(env_value "$INFRA_ENV" MINIO_ROOT_PASSWORD)"
[ -n "$ROOT_USER" ] && [ -n "$ROOT_PASS" ] || die "MINIO_ROOT_USER / MINIO_ROOT_PASSWORD are not set in $INFRA_ENV"
docker exec "$MINIO_CONTAINER" mc alias set local http://127.0.0.1:9000 "$ROOT_USER" "$ROOT_PASS" >/dev/null

# `minio` is the container's service name on the same network.
ENDPOINT="$(env_value "$APP_ENV_FILE" MINIO_ENDPOINT)"
[[ -z "$ENDPOINT" || "$ENDPOINT" =~ ^(https?://)?($MINIO_CONTAINER|minio)(:|$) ]] \
  || die "$APP_SLUG keeps its files at $ENDPOINT, not in the shared MinIO"
EXISTING_KEY="$(env_value "$APP_ENV_FILE" MINIO_ACCESS_KEY)"
BUCKET="$(env_value "$APP_ENV_FILE" MINIO_BUCKET)"
[ -n "$BUCKET" ] || die "MINIO_BUCKET is not set in $APP_ENV_FILE. Set it to the bucket $APP_SLUG uses; guessing it would cut the app off from its files."
SHARED_BUCKET="$(env_value "$APP_DIR/backend/.env.docker" TRANSPARENCY_SHARED_BUCKET)"
SHARED_BUCKET="${SHARED_BUCKET:-$DEFAULT_SHARED_BUCKET}"
# Compose drops a trailing `# comment` from .env and env_value doesn't. A policy for
# the longer name would attach cleanly and cut the app off from its files.
for name in "$BUCKET" "$SHARED_BUCKET"; do
  [[ "$name" =~ ^[a-z0-9][a-z0-9.-]+[a-z0-9]$ ]] || die "not a bucket name: '$name'. Put only the name on its line in the env file."
done
[[ ! "$EXISTING_KEY" =~ [[:space:]#] ]] || die "MINIO_ACCESS_KEY in $APP_ENV_FILE has a space or a comment after it. Put only the key on that line."
WRITES_SHARED=no
[[ "$(env_value "$APP_DIR/backend/.env.docker" TRANSPARENCY_PRIMARY)" =~ ^([Tt][Rr][Uu][Ee]|1|[Yy][Ee][Ss]|[Oo][Nn])$ ]] && WRITES_SHARED=yes

in_minio() { docker exec "$MINIO_CONTAINER" mc admin "$@" >/dev/null 2>&1; }

# user: a MinIO user, which a policy limits.
# child: made under the root login (`svcacct add`), so it can do whatever root can.
# none: no key, a key MinIO doesn't know, or the root login itself.
key_kind() {
  if [ -z "$1" ] || [ "$1" = "$ROOT_USER" ]; then echo none
  elif in_minio user info local "$1"; then echo user
  elif in_minio user svcacct info local "$1"; then echo child
  else echo none
  fi
}

remove_key() {
  case "$(key_kind "$1")" in
    user) docker exec "$MINIO_CONTAINER" mc admin user remove local "$1" >/dev/null ;;
    child) docker exec "$MINIO_CONTAINER" mc admin user svcacct rm local "$1" >/dev/null ;;
  esac
}

without_keys() { sed -E '/^MINIO_(ACCESS_KEY|SECRET_KEY)=/d' "$APP_ENV_FILE"; }

# Same directory, so the rename is atomic and the file is never half written. Copied
# first to keep its owner and mode: under sudo a new file would be root's, and a
# deploy that runs as another user could no longer read it.
replace_env_file() {
  local fresh="$APP_ENV_FILE.new"
  cp -p "$APP_ENV_FILE" "$fresh"
  cat > "$fresh"
  mv "$fresh" "$APP_ENV_FILE"
}

# `docker compose restart` keeps a container's old environment, so the containers
# are recreated, on the image they run now rather than on :latest.
recreate_containers() {
  local api image
  api="$(docker ps -q --filter "label=com.docker.compose.project=$APP_SLUG" --filter "label=com.docker.compose.service=api")"
  if [ -z "$api" ]; then
    say "  $APP_SLUG is not running; its next deploy picks the key up"
    return 0
  fi
  image="$(docker inspect --format '{{.Config.Image}}' "$api")"
  IMAGE_TAG="${image##*:}" docker compose --project-directory "$APP_DIR" -f "$APP_COMPOSE" up -d --wait
}

case "$MODE" in
  scope)
    [ "$(key_kind "$EXISTING_KEY")" = user ] \
      || die "the key in $APP_ENV_FILE is missing, unknown to MinIO, or has the root login's own access, so it can't be limited. Replace it: $0 $APP_SLUG --rotate"
    scope_app_user "$MINIO_CONTAINER" "$APP_SLUG" "$EXISTING_KEY" "$BUCKET" "$SHARED_BUCKET" "$WRITES_SHARED"
    say "$APP_SLUG's key now reaches only $BUCKET and $SHARED_BUCKET (writes to $SHARED_BUCKET: $WRITES_SHARED)."
    exit 0 ;;
  rollback)
    remove_key "$EXISTING_KEY"
    without_keys | replace_env_file
    say "Removed $APP_SLUG's key from MinIO and $APP_ENV_FILE. Bucket $BUCKET is untouched."
    exit 0 ;;
  create)
    [ "$(key_kind "$EXISTING_KEY")" = none ] \
      || die "$APP_SLUG already has a key. Use --scope to limit it, or --rotate to replace it." ;;
esac

ACCESS_KEY="$(openssl rand -hex 8)"
SECRET_KEY="$(openssl rand -hex 20)"

say "Step 1/3: creating the MinIO user, limited to $BUCKET and $SHARED_BUCKET"
docker exec "$MINIO_CONTAINER" mc admin user add local "$ACCESS_KEY" "$SECRET_KEY" >/dev/null
scope_app_user "$MINIO_CONTAINER" "$APP_SLUG" "$ACCESS_KEY" "$BUCKET" "$SHARED_BUCKET" "$WRITES_SHARED"

say "Step 2/3: writing the key to $APP_ENV_FILE (previous version: $APP_ENV_FILE.bak)"
cp -p "$APP_ENV_FILE" "$APP_ENV_FILE.bak"
{
  without_keys | sed -E '/^MINIO_(ENDPOINT|PUBLIC_ENDPOINT|BUCKET|SECURE)=/d; /^# MinIO storage -- managed by/d'
  cat <<LINES
# MinIO storage -- managed by infra/bootstrap-app-minio.sh
MINIO_ENDPOINT=$MINIO_CONTAINER:9000
MINIO_PUBLIC_ENDPOINT=$PUBLIC_ENDPOINT
MINIO_ACCESS_KEY=$ACCESS_KEY
MINIO_SECRET_KEY=$SECRET_KEY
MINIO_BUCKET=$BUCKET
MINIO_SECURE=false
LINES
} | replace_env_file

say "Step 3/3: recreating $APP_SLUG's containers with the new key"
# Running this again would only replace the new key, so say what is left to do.
case "$(key_kind "$EXISTING_KEY")" in
  user) REMOVE_OLD="user remove" ;;
  child) REMOVE_OLD="user svcacct rm" ;;
  *) REMOVE_OLD="" ;;
esac
if [ -n "$REMOVE_OLD" ]; then
  trap 'printf "ERROR: %s did not come up on its new key. The old key still works. Once the app is healthy, remove it: docker exec %s mc admin %s local %s\n" "$APP_SLUG" "$MINIO_CONTAINER" "$REMOVE_OLD" "$EXISTING_KEY" >&2' EXIT
fi
recreate_containers
trap - EXIT

remove_key "$EXISTING_KEY"
say "Done. Check an upload and a download in the app; the bucket is created when the app starts."
