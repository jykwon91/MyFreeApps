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
# Every key not yet known to be gone is listed in .env.minio-keys next to that file.
# If --rotate stops halfway, run it again: it finishes that rotation and removes them.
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
KEYS_FILE="$(dirname "$APP_ENV_FILE")/.env.minio-keys"

# A deploy running at the same time could start containers on the key removed here.
# Opened for reading, and never created: the deploy user must stay its owner.
DEPLOY_LOCK=/tmp/myfreeapps-deploy.lock
if [ "$MODE" != scope ] && [ -e "$DEPLOY_LOCK" ]; then
  exec 9< "$DEPLOY_LOCK"
  flock -w 900 9 || die "a deploy is holding the deploy lock; try again after it"
fi

grep -qx "$MINIO_CONTAINER" <<< "$(docker ps --format '{{.Names}}')" \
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

# other_apps_with <KEY> <value>: the other apps whose env files, or committed example,
# set that value.
other_apps_with() {
  local dir file
  [ -n "$2" ] || return 0
  for dir in "$REPO_ROOT"/apps/*/; do
    [ "$(basename "$dir")" != "$APP_SLUG" ] || continue
    for file in "$dir/.env" "$dir/backend/.env.docker" "$dir/backend/.env.docker.example"; do
      if [ "$(env_value "$file" "$1")" = "$2" ]; then basename "$dir"; break; fi
    done
  done
}

# The policy opens whatever is named here, so a wrong name opens someone else's files.
[ "$BUCKET" != "$SHARED_BUCKET" ] && [ "$BUCKET" != "$DEFAULT_SHARED_BUCKET" ] \
  || die "MINIO_BUCKET is $BUCKET, the bucket every app reads. Set it to $APP_SLUG's own."
for name in "$BUCKET" "$SHARED_BUCKET"; do
  OWNER="$(other_apps_with MINIO_BUCKET "$name")"
  [ -z "$OWNER" ] || die "the bucket $name belongs to $OWNER, so $APP_SLUG's key can't be given it"
done
[[ ! "$EXISTING_KEY" =~ [[:space:]#] ]] || die "MINIO_ACCESS_KEY in $APP_ENV_FILE has a space or a comment after it. Put only the key on that line."
WRITES_SHARED=no
[[ "$(env_value "$APP_DIR/backend/.env.docker" TRANSPARENCY_PRIMARY)" =~ ^([Tt][Rr][Uu][Ee]|1|[Yy][Ee][Ss]|[Oo][Nn])$ ]] && WRITES_SHARED=yes

# mc_admin <args...>: fills ANSWER with its JSON. Fails when MinIO refuses.
mc_admin() { ANSWER="$(docker exec "$MINIO_CONTAINER" mc --json admin "$@" 2>&1)"; }

# find_key <access-key>: sets KEY_KIND. Stops the script when MinIO can't say, because
# "couldn't ask" must never pass for "no such key".
#
# user: a MinIO user, which a policy limits.
# child: made under the root login (`svcacct add`), so it can do whatever root can.
# none: no key, a key MinIO doesn't know, or the root login itself.
find_key() {
  KEY_KIND=none
  if [ -z "$1" ] || [ "$1" = "$ROOT_USER" ]; then return 0; fi
  if mc_admin user info local "$1"; then KEY_KIND=user; return 0; fi
  # The second code is how it answers for a key that is a child.
  [[ "$ANSWER" =~ XMinioAdminNoSuchUser|XMinioIAMActionNotAllowed ]] || die "couldn't look up the key $1 in MinIO: $ANSWER"
  if mc_admin user svcacct info local "$1"; then KEY_KIND=child; return 0; fi
  [[ "$ANSWER" =~ XMinioInvalidIAMCredentials|XMinioAdminServiceAccountNotFound ]] || die "couldn't look up the key $1 in MinIO: $ANSWER"
}

# containers_with <access-key> [<app to leave out>]: the running containers started with
# the key, under whatever name they hold it.
containers_with() {
  local ids settings name app setting
  # `set -e` is off inside $( ), and no answer from docker must not read as "none".
  ids="$(docker ps -q)" || return 1
  # shellcheck disable=SC2086  # one id per word
  settings="$(docker inspect --format '{{$from := printf "%s [%s]" .Name (index .Config.Labels "com.docker.compose.project")}}{{range .Config.Env}}{{println $from .}}{{end}}' $ids)" || return 1
  while read -r name app setting; do
    if [ "${setting#*=}" = "$1" ] && [ "$app" != "[${2:--}]" ]; then printf '%s\n' "${name#/}"; fi
  done <<< "$settings"
}

# check_no_other_app_uses <access-key>: its env files say what it starts on next, its
# containers what it runs on now.
check_no_other_app_uses() {
  local users
  users="$(other_apps_with MINIO_ACCESS_KEY "$1")"
  [ -z "$users" ] || die "the key $1 is also the key of" $users "- rotate theirs, then run this again"
  users="$(containers_with "$1" "$APP_SLUG")"
  [ -z "$users" ] || die "another app's containers still run on the key $1:" $users
}

remove_key() {
  local users
  [ -n "$1" ] || return 0
  check_no_other_app_uses "$1"
  # --rollback takes the key away from this app while it runs; nothing else may.
  if [ "$MODE" != rollback ]; then
    users="$(containers_with "$1")"
    [ -z "$users" ] || die "these containers still run on the old key $1:" $users
  fi
  find_key "$1"
  case "$KEY_KIND" in
    user) mc_admin user remove local "$1" || die "couldn't remove the key $1: $ANSWER" ;;
    child) mc_admin user svcacct rm local "$1" || die "couldn't remove the key $1: $ANSWER" ;;
  esac
  find_key "$1"
  [ "$KEY_KIND" = none ] || die "MinIO still accepts the key $1 after removing it"
}

noted_keys() { [ ! -f "$KEYS_FILE" ] || cat "$KEYS_FILE"; }

# note_keys <old key, or nothing> <new key>: in one write. The old key alone at the end
# of the list would read as a rotation that only has to be finished.
note_keys() {
  local key added=""
  for key in "$@"; do
    [ -z "$key" ] || grep -qxF -- "$key" <<< "$(noted_keys)" || added+="$key"$'\n'
  done
  (umask 077; printf '%s' "$added" >> "$KEYS_FILE")
}

# remove_noted_keys [<key to keep>]
remove_noted_keys() {
  local key
  for key in $(noted_keys); do
    [ "$key" = "${1:-}" ] || remove_key "$key"
  done
  rm -f "$KEYS_FILE"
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
# are recreated, on the image they run now rather than on :latest. A worker holds the
# key too, so any backend container counts, not only the api.
recreate_containers() {
  local ids image
  ids="$(docker ps -q --filter "label=com.docker.compose.project=$APP_SLUG")"
  # shellcheck disable=SC2086  # one id per word
  image="$([ -z "$ids" ] || docker inspect --format '{{.Config.Image}}' $ids)"
  image="$(sed -n '/-backend:/{p;q;}' <<< "$image")"
  if [ -z "$image" ]; then
    say "  $APP_SLUG is not running; its next deploy picks the key up"
    return 0
  fi
  IMAGE_TAG="${image##*:}" docker compose --project-directory "$APP_DIR" -f "$APP_COMPOSE" up -d --wait
}

case "$MODE" in
  scope)
    find_key "$EXISTING_KEY"
    [ "$KEY_KIND" = user ] \
      || die "the key in $APP_ENV_FILE is missing, unknown to MinIO, or has the root login's own access, so it can't be limited. Replace it: $0 $APP_SLUG --rotate"
    check_no_other_app_uses "$EXISTING_KEY"
    scope_app_user "$MINIO_CONTAINER" "$APP_SLUG" "$EXISTING_KEY" "$BUCKET" "$SHARED_BUCKET" "$WRITES_SHARED"
    say "$APP_SLUG's key now reaches only $BUCKET and $SHARED_BUCKET (writes to $SHARED_BUCKET: $WRITES_SHARED)."
    [ ! -f "$KEYS_FILE" ] || say "WARNING: an earlier --rotate didn't finish, so an older key may still work. Finish it: $0 $APP_SLUG --rotate" >&2
    exit 0 ;;
  rollback)
    remove_key "$EXISTING_KEY"
    remove_noted_keys
    without_keys | replace_env_file
    say "Removed $APP_SLUG's key from MinIO and $APP_ENV_FILE. Bucket $BUCKET is untouched."
    exit 0 ;;
  create)
    find_key "$EXISTING_KEY"
    [ "$KEY_KIND" = none ] \
      || die "$APP_SLUG already has a key. Use --scope to limit it, or --rotate to replace it." ;;
esac

find_key "$EXISTING_KEY"
trap 'printf "ERROR: not finished, and %s'"'"'s old key, if it had one, still works. Fix the error above, then run: %s %s --rotate\n" "$APP_SLUG" "$0" "$APP_SLUG" >&2' EXIT

if [ "$KEY_KIND" = user ] && [ "$(noted_keys | tail -n 1)" = "$EXISTING_KEY" ]; then
  # The last key an earlier run made is in the env file: only the end of it is left.
  say "Finishing the rotation an earlier run started"
  ACCESS_KEY="$EXISTING_KEY"
  scope_app_user "$MINIO_CONTAINER" "$APP_SLUG" "$ACCESS_KEY" "$BUCKET" "$SHARED_BUCKET" "$WRITES_SHARED"
else
  ACCESS_KEY="$(openssl rand -hex 8)"
  SECRET_KEY="$(openssl rand -hex 20)"
  OLD_KEY=""
  [ "$KEY_KIND" = none ] || OLD_KEY="$EXISTING_KEY"
  note_keys "$OLD_KEY" "$ACCESS_KEY"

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
fi

say "Step 3/3: recreating $APP_SLUG's containers with the new key, then removing the old one"
recreate_containers
remove_noted_keys "$ACCESS_KEY"
trap - EXIT
say "Done. Check an upload and a download in the app; the bucket is created when the app starts."
