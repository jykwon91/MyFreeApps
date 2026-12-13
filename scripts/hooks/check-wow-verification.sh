#!/bin/sh
# Refuse a push whose WoW Forever data doesn't match the record of the Blizzard check.
#
# Runs backend/tests/test_wow_verification_manifests.py (no credentials, no database, only
# the backend's dev dependency group) against each pushed commit, and only when that commit's branch changes
# the data or the scripts the test reads. Reads pre-push's stdin:
#   <local ref> <local sha> <remote ref> <remote sha>
set -eu

APP=apps/mygamingassistant
TEST=tests/test_wow_verification_manifests.py
DATA="$APP/api-client/src/wow/data"
SCRIPTS="$APP/backend/scripts"
# What uv needs to install the backend's dev group (pytest, and numpy for the generators the test imports).
PROJECT="$APP/backend/pyproject.toml $APP/backend/uv.lock"

cd "$(git rev-parse --show-toplevel)"
snapshot=""
trap '[ -z "$snapshot" ] || rm -rf "$snapshot"' EXIT

while read -r _local_ref local_sha _remote_ref _remote_sha; do
    case "$local_sha" in
        *[!0]*) ;;
        *) continue ;; # deleting a branch
    esac
    base=$(git merge-base refs/remotes/origin/main "$local_sha")
    changed=$(git diff --name-only "$base" "$local_sha" -- "$DATA" "$SCRIPTS" "$APP/backend/$TEST")
    [ -n "$changed" ] || continue

    echo "Checking the WoW data against its Blizzard verification record..."
    if ! command -v uv >/dev/null 2>&1; then
        echo "uv is needed to run $TEST (install: https://docs.astral.sh/uv/)" >&2
        exit 1
    fi
    # The pushed commit, not the working tree: an uncommitted fix must not let a push through.
    snapshot=$(mktemp -d)
    git archive --output="$snapshot/commit.tar" "$local_sha" -- "$DATA" "$SCRIPTS" "$APP/backend/$TEST" $PROJECT
    (cd "$snapshot" && tar -xf commit.tar)
    if ! (cd "$snapshot/$APP/backend" &&
        uv run --quiet --frozen --only-group dev python -m pytest --noconftest -q -p no:cacheprovider "$TEST"); then
        echo "Push refused: in $APP/backend run \`python -m scripts.wow_verify.build\` (needs BLIZZARD_CLIENT_ID" >&2
        echo "and BLIZZARD_CLIENT_SECRET), or register a new file in scripts/wow_verify/claims.py or coverage.py," >&2
        echo "then commit and push again." >&2
        exit 1
    fi
    rm -rf "$snapshot"
    snapshot=""
done
