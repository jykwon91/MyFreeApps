#!/bin/bash
# The daily WoW Forever data refresh on macOS, run by the launchd agent install.sh
# registers. Same behaviour as run.ps1 (the legacy Windows task): makes a fresh
# worktree off origin/main, runs Claude Code headless on prompt.md, and shows a
# notification when a person is needed. It has to run on the machine with the game:
# the refresh reads the client's caches.
#   run.sh --repo <MyFreeApps checkout> [--model sonnet] [--state-dir DIR] [--timeout-minutes 210] [--dry-run]
# --dry-run does the setup and cleanup and runs `check` instead of starting Claude.

ORIGINAL_ARGS=("$@")
REPO=''
MODEL='sonnet'
STATE_DIR="$HOME/Library/Application Support/MGAWowRefresh"
# Under a few hours, so a hung run is reported from here.
TIMEOUT_MINUTES=210
DRY_RUN=0
while [ $# -gt 0 ]; do
    case "$1" in
        --repo) REPO="$2"; shift 2 ;;
        --model) MODEL="$2"; shift 2 ;;
        --state-dir) STATE_DIR="$2"; shift 2 ;;
        --timeout-minutes) TIMEOUT_MINUTES="$2"; shift 2 ;;
        --dry-run) DRY_RUN=1; shift ;;
        *) echo "Unknown argument: $1" >&2; exit 2 ;;
    esac
done
if [ -z "$REPO" ]; then echo "--repo <MyFreeApps checkout> is required." >&2; exit 2; fi

# Keep the Mac awake for the length of the run (launchd agents start with a bare PATH, set below).
if [ -z "$MGA_CAFFEINATED" ] && command -v caffeinate > /dev/null 2>&1; then
    MGA_CAFFEINATED=1 exec caffeinate -i "$0" "${ORIGINAL_ARGS[@]}"
fi
export PATH="$HOME/.local/bin:$HOME/.claude/local:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"

STAMP=$(date +%Y%m%d-%H%M)
LOG_DIR="$STATE_DIR/logs"
mkdir -p "$LOG_DIR"
LOG="$LOG_DIR/$STAMP.log"
WORKTREE="$REPO-worktrees/wow-daily-$STAMP"
LOCK="$STATE_DIR/run.lock"
APP='apps/mygamingassistant/backend'

run_log() { echo "$(date +%H:%M:%S) $*" >> "$LOG"; }

show_notice() {
    osascript -e 'on run argv' -e 'display notification (item 1 of argv) with title "WoW Forever data refresh"' -e 'end run' -- "$1" > /dev/null 2>&1
}

stop_run() {
    run_log "FAILED: $1"
    if [ "$DRY_RUN" -eq 0 ]; then show_notice "$1 Log: $LOG"; fi
    exit 1
}

# One run at a time (macOS has no flock): mkdir is atomic, and the pid in it tells a live run from a leftover.
if ! mkdir "$LOCK" 2> /dev/null; then
    holder=$(cat "$LOCK/pid" 2> /dev/null)
    if [ -n "$holder" ] && kill -0 "$holder" 2> /dev/null; then
        echo "$(date +%Y-%m-%dT%H:%M:%S) skipped: run $holder still holds $LOCK" >> "$STATE_DIR/skipped.log"
        exit 0
    fi
    rm -rf "$LOCK"
    mkdir "$LOCK" || { echo "Could not take $LOCK" >&2; exit 1; }
fi
echo $$ > "$LOCK/pid"
trap 'rm -rf "$LOCK"' EXIT

# A run killed from outside (reboot, sleep, the timeout) never got to report itself.
previous=$(ls "$LOG_DIR"/*.log 2> /dev/null | sort | tail -n 1)
if [ "$DRY_RUN" -eq 0 ] && [ -n "$previous" ] && ! grep -Eq ' (done|FAILED): ' "$previous"; then
    show_notice "The previous run never finished. Log: $previous"
fi

run_log "start repo=$REPO worktree=$WORKTREE dryRun=$DRY_RUN"

git -C "$REPO" fetch --quiet origin main >> "$LOG" 2>&1 || stop_run 'git fetch failed.'
git -C "$REPO" worktree add --quiet --detach "$WORKTREE" origin/main >> "$LOG" 2>&1 || stop_run 'Could not create the worktree.'

# The agent runs the copy install.sh made, so a change to run.sh (the MGA_UNATTENDED guard below, for one) reaches this Mac
# only when install.sh is run again. A copy that differs from origin/main's stops here instead of running out of date.
CURRENT="$WORKTREE/$APP/scripts/wow_refresh/daily/run.sh"
[ -f "$CURRENT" ] || stop_run 'run.sh is missing on origin/main.'
if [ "$(shasum -a 256 "$0" | cut -d' ' -f1)" != "$(shasum -a 256 "$CURRENT" | cut -d' ' -f1)" ]; then
    # install.sh from this worktree copies exactly the bytes compared here; from a checkout parked on an older commit it would copy the stale file again.
    stop_run "This installed run.sh is out of date with origin/main. Re-run install.sh from the worktree this run left behind: bash $(dirname "$CURRENT")/install.sh --repo $REPO --apply (from the main checkout instead, git pull first)."
fi
for file in "$APP/.env" "$APP/scripts/.env.r2"; do
    [ -f "$REPO/$file" ] || stop_run "Missing $REPO/$file."
    cp "$REPO/$file" "$WORKTREE/$file" 2> /dev/null || stop_run "Could not copy $REPO/$file."
done

VENV_BIN="$REPO/$APP/.venv/bin"
[ -x "$VENV_BIN/python" ] || stop_run "Missing the backend venv at $VENV_BIN."
export PATH="$VENV_BIN:$PATH"
export PYTHONPATH="$WORKTREE/packages/shared-backend:$WORKTREE/$APP"

# The game's caches, where the Mac client keeps them (scripts/wow_client_paths.py has the same defaults).
FOREVER_ROOT="${WOW_FOREVER_ROOT:-/Applications/World of Warcraft/_forever_}"
export WOW_FOREVER_HOTFIX_CACHE="${WOW_FOREVER_HOTFIX_CACHE:-$FOREVER_ROOT/Cache/ADB/enUS/DBCache.bin}"
export WOW_FOREVER_QUEST_CACHE="${WOW_FOREVER_QUEST_CACHE:-$FOREVER_ROOT/Cache/WDB/enUS/questcache.wdb}"
export WOW_FOREVER_CREATURE_CACHE="${WOW_FOREVER_CREATURE_CACHE:-$FOREVER_ROOT/Cache/WDB/enUS/creaturecache.wdb}"

# Stops a process and everything it started, by exact pid.
stop_tree() {
    local child
    for child in $(pgrep -P "$1" 2> /dev/null); do stop_tree "$child"; done
    kill "$1" 2> /dev/null
}

RESULT='failed'
if [ "$DRY_RUN" -eq 1 ]; then
    (cd "$WORKTREE/$APP" && python -m scripts.wow_refresh check >> "$LOG" 2>&1)
    code=$?
    if [ "$code" -eq 0 ] || [ "$code" -eq 10 ]; then RESULT='nothing-new'; fi
    run_log "dry run: check exited $code"
else
    PROMPT_FILE="$WORKTREE/$APP/scripts/wow_refresh/daily/prompt.md"
    [ -f "$PROMPT_FILE" ] || stop_run 'prompt.md is missing on origin/main.'
    CLAUDE=$(command -v claude)
    [ -n "$CLAUDE" ] || stop_run 'claude is not on PATH.'
    # Read by scripts.unattended: the runbook's accept-an-upstream-change steps refuse to run under it.
    export MGA_UNATTENDED=1
    OUT_FILE="$LOG_DIR/$STAMP.claude.txt"
    ERR_FILE="$LOG_DIR/$STAMP.claude-errors.txt"
    # --strict-mcp-config: an unattended run reading web pages gets no mail or drive tools.
    (cd "$WORKTREE" && exec "$CLAUDE" -p --model "$MODEL" --permission-mode auto --strict-mcp-config < "$PROMPT_FILE" > "$OUT_FILE" 2> "$ERR_FILE") &
    claude_pid=$!
    deadline=$(( $(date +%s) + TIMEOUT_MINUTES * 60 ))
    while kill -0 "$claude_pid" 2> /dev/null; do
        if [ "$(date +%s)" -ge "$deadline" ]; then
            stop_tree "$claude_pid"
            stop_run "claude ran past $TIMEOUT_MINUTES minutes and was stopped; check for an open or merged PR."
        fi
        sleep 5
    done
    wait "$claude_pid"
    code=$?
    cat "$OUT_FILE" "$ERR_FILE" >> "$LOG" 2> /dev/null
    last=$(cat "$OUT_FILE" "$ERR_FILE" 2> /dev/null | grep -E '^RESULT: (nothing-new|shipped|left-open|failed)[[:space:]]*$' | tail -n 1)
    if [ "$code" -eq 0 ] && [ -n "$last" ]; then RESULT=$(echo "$last" | sed -E 's/^RESULT:[[:space:]]*//; s/[[:space:]]+$//'); fi
    run_log "claude exited $code, result=$RESULT"
fi

# A worktree with unfinished work is kept for a person, without the credentials.
dirty=$(git -C "$WORKTREE" status --porcelain) || stop_run "git status failed; kept $WORKTREE."
if [ "$RESULT" = 'nothing-new' ] && [ -n "$dirty" ] && [ "$DRY_RUN" -eq 0 ]; then RESULT='failed'; fi
if { [ "$RESULT" = 'nothing-new' ] || [ "$RESULT" = 'shipped' ]; } && [ -z "$dirty" ]; then
    git -C "$REPO" worktree remove --force "$WORKTREE" >> "$LOG" 2>&1 || stop_run "Could not remove $WORKTREE."
else
    rm -f "$WORKTREE/$APP/.env" "$WORKTREE/$APP/scripts/.env.r2"
    run_log "kept $WORKTREE"
fi

find "$LOG_DIR" -type f -mtime +30 -delete 2> /dev/null

if [ "$RESULT" = 'left-open' ] && [ "$DRY_RUN" -eq 0 ]; then show_notice "A refresh PR is waiting for you. Log: $LOG"; fi
if [ "$RESULT" = 'failed' ]; then stop_run 'The run failed.'; fi
run_log "done: $RESULT"
