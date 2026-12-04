#!/usr/bin/env bash
# Wait for a commit's GitHub Actions runs and for the deploys that ship it (its
# own, or a later commit's that contains it). Run from inside the repo. Exits 1
# naming what didn't succeed, 2 naming what is still missing after a timeout in
# which nothing failed.
#
#   scripts/agent/wait-runs.sh <sha | pr number> [--workflow <name substring>] [--timeout-min N]
exec python3 "$(dirname "$0")/wait_runs.py" "$@"
