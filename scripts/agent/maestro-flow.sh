#!/bin/bash
# Runs one Maestro flow on an iOS simulator and prints the last lines of its output.
#
#   maestro-flow.sh <app-id> <simulator-udid> <work-dir> <name>   (flow steps on stdin)
#
# Writes <work-dir>/flows/<name>.yaml (the appId header, "---", then the steps read from stdin), runs it,
# and saves a screenshot to <work-dir>/shots/<name>.png. <work-dir> is outside the repo, e.g. the
# session scratchpad. The steps are capped at 64 KiB: a hand-written wrapper that ran a bare `cat`
# over a stream that never ended filled the owner's disk (500 GB) twice, so an oversized or endless
# stdin stops here with exit 2 and nothing is written past the cap.
set -euo pipefail

MAX_STEP_BYTES=65536

if [ "$#" -ne 4 ]; then
  echo "usage: maestro-flow.sh <app-id> <simulator-udid> <work-dir> <name>   (steps on stdin)" >&2
  exit 2
fi
app_id=$1
udid=$2
work_dir=$3
name=$4

case "$name" in
  *[!A-Za-z0-9_-]* | "") echo "flow name must be letters, digits, - or _ only" >&2; exit 2 ;;
esac
case "$work_dir" in
  /*) ;;
  *) echo "work-dir must be an absolute path" >&2; exit 2 ;;
esac
repo_root=$(git rev-parse --show-toplevel 2>/dev/null || true)
if [ -n "$repo_root" ]; then
  case "$work_dir/" in
    "$repo_root"/*) echo "work-dir must be outside the repo" >&2; exit 2 ;;
  esac
fi

mkdir -p "$work_dir/flows" "$work_dir/shots"
flow="$work_dir/flows/$name.yaml"

steps=$(mktemp "$work_dir/flows/.steps.XXXXXX")
trap 'rm -f "$steps"' EXIT
# One byte more than the cap, so an oversized input is told apart from one exactly at the cap.
( ulimit -f 256; head -c $((MAX_STEP_BYTES + 1)) > "$steps" )
if [ "$(wc -c < "$steps")" -gt "$MAX_STEP_BYTES" ]; then
  echo "flow steps are larger than $MAX_STEP_BYTES bytes: not written" >&2
  exit 2
fi
{ echo "appId: $app_id"; echo "---"; cat "$steps"; } > "$flow"

export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true MAESTRO_DISABLE_UPDATE_CHECK=true
export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home}"
export PATH="$JAVA_HOME/bin:$PATH"

log=$(mktemp "$work_dir/flows/.log.XXXXXX")
trap 'rm -f "$steps" "$log"' EXIT
status=0
# tail -c keeps only the last MiB of output, so a run that prints without end can't fill the disk either.
maestro --device "$udid" test "$flow" 2>&1 | tail -c 1048576 > "$log" || status=$?
grep -v '^$' "$log" | tail -n 15 || true
xcrun simctl io "$udid" screenshot "$work_dir/shots/$name.png" >/dev/null 2>&1 || true
echo "shot: $work_dir/shots/$name.png"
exit "$status"
