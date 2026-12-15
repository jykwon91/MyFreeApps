#!/bin/bash
# The daily WoW Forever data refresh on macOS, run by the launchd agent install.sh
# registers. Same behaviour as run.ps1 (the legacy Windows task): makes a fresh
# worktree off origin/main, runs Claude Code headless on prompt.md, and shows a
# notification when a person is needed. It has to run on the machine with the game:
# the refresh reads the client's caches (scripts/wow_client_paths.py knows where).
#   run.sh --repo <MyFreeApps checkout> [--model sonnet] [--state-dir DIR] [--timeout-minutes 210] [--dry-run]
# --dry-run does the setup and cleanup and runs `check` instead of starting Claude.

umask 077

# An absolute path to this file: the hash check, the lock check and the caffeinate restart all use it.
SELF="$0"
case "$SELF" in
    /*) ;;
    *) SELF="$(cd "$(dirname "$SELF")" && pwd)/$(basename "$SELF")" ;;
esac
ORIGINAL_ARGS=("$@")
REPO=''
MODEL='sonnet'
STATE_DIR="$HOME/Library/Application Support/MGAWowRefresh"
# Under a few hours, so a hung run is reported from here.
TIMEOUT_SECONDS=''
TIMEOUT_MINUTES=210
DRY_RUN=0
while [ $# -gt 0 ]; do
    case "$1" in
        --repo) REPO="$2"; shift 2 ;;
        --model) MODEL="$2"; shift 2 ;;
        --state-dir) STATE_DIR="$2"; shift 2 ;;
        --timeout-minutes) TIMEOUT_MINUTES="$2"; shift 2 ;;
        --timeout-seconds) TIMEOUT_SECONDS="$2"; shift 2 ;;
        --dry-run) DRY_RUN=1; shift ;;
        *) echo "Unknown argument: $1" >&2; exit 2 ;;
    esac
done
if [ -z "$REPO" ]; then echo "--repo <MyFreeApps checkout> is required." >&2; exit 2; fi
if [ -z "$TIMEOUT_SECONDS" ]; then TIMEOUT_SECONDS=$((TIMEOUT_MINUTES * 60)); fi

# Keep the Mac awake for the length of the run. The wall-clock timeout below keeps counting while the lid is closed.
if [ -z "$MGA_CAFFEINATED" ] && command -v caffeinate > /dev/null 2>&1; then
    MGA_CAFFEINATED=1 exec caffeinate -i /bin/bash "$SELF" "${ORIGINAL_ARGS[@]}"
fi
# launchd agents start with a bare PATH; these come last so anything already on it wins.
export PATH="$PATH:$HOME/.local/bin:$HOME/.claude/local:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

STAMP=$(date +%Y%m%d-%H%M)
LOG_DIR="$STATE_DIR/logs"
mkdir -p "$LOG_DIR"
LOG="$LOG_DIR/$STAMP.log"
WORKTREE="$REPO-worktrees/wow-daily-$STAMP"
LOCK="$STATE_DIR/run.lock"
APP='apps/mygamingassistant/backend'
LOCK_OWNED=0
KEEP_LOCK=0
WORKTREE_MADE=0
CLAUDE_PID=''
SURVIVOR_PID=''

run_log() { echo "$(date +%H:%M:%S) $*" >> "$LOG"; }

show_notice() {
    osascript -e 'on run argv' -e 'display notification (item 1 of argv) with title "WoW Forever data refresh"' -e 'end run' -- "$1" > /dev/null 2>&1
}

# The two git-ignored credential files a run copies into its worktree.
remove_secrets() {
    rm -f "$1/$APP/.env" "$1/$APP/scripts/.env.r2"
}

# Everything below this pid, found with each process stopped first so it cannot fork more.
collect_tree() {
    local child
    kill -STOP "$1" 2> /dev/null
    TREE_PIDS="$TREE_PIDS $1"
    for child in $(pgrep -P "$1" 2> /dev/null); do collect_tree "$child"; done
}

# Stops claude and everything it started, by exact pid: TERM, a grace period, then KILL.
# Never a name pattern or a process group. Returns 1 when something survived.
stop_claude() {
    local pid="$1" command p waited=0 alive
    kill -0 "$pid" 2> /dev/null || return 0
    command=$(ps -p "$pid" -o command= 2> /dev/null)
    case "$command" in
        *"$CLAUDE"* | *"$SELF"*) ;;
        *) return 0 ;;
    esac
    TREE_PIDS=''
    collect_tree "$pid"
    for p in $TREE_PIDS; do kill -TERM "$p" 2> /dev/null; kill -CONT "$p" 2> /dev/null; done
    while [ "$waited" -lt "${STOP_GRACE_SECONDS:-10}" ]; do
        alive=0
        for p in $TREE_PIDS; do if kill -0 "$p" 2> /dev/null; then alive=1; fi; done
        [ "$alive" -eq 0 ] && return 0
        sleep 1
        waited=$((waited + 1))
    done
    alive=0
    for p in $TREE_PIDS; do
        if kill -0 "$p" 2> /dev/null; then kill -KILL "$p" 2> /dev/null; kill -CONT "$p" 2> /dev/null; alive=1; fi
    done
    [ "$alive" -eq 0 ] && return 0
    sleep 1
    for p in $TREE_PIDS; do if kill -0 "$p" 2> /dev/null; then SURVIVOR_PID="$p"; return 1; fi; done
    return 0
}

# Runs on every way out (a failure, the timeout, a kill). It ignores further signals while it works, because bash does not run
# the EXIT trap twice. Credentials go first, then claude; the lock is freed only once no claude of ours is left, and a survivor
# is recorded in it so the next run refuses until that process is gone. A skipped run (no lock, no worktree of its own) touches nothing.
cleanup() {
    trap '' TERM INT HUP
    [ "$LOCK_OWNED" -eq 1 ] || return 0
    if [ "$WORKTREE_MADE" -eq 1 ]; then remove_secrets "$WORKTREE"; fi
    if [ -n "$CLAUDE_PID" ] && ! stop_claude "$CLAUDE_PID"; then
        KEEP_LOCK=1
        printf '%s' "$SURVIVOR_PID" > "$LOCK/survivor"
        ps -p "$SURVIVOR_PID" -o command= > "$LOCK/survivor.command" 2> /dev/null
    fi
    if [ "$KEEP_LOCK" -eq 0 ]; then rm -rf "$LOCK"; fi
}
trap cleanup EXIT
trap 'trap "" TERM INT HUP; exit 143' TERM INT HUP

stop_run() {
    trap '' TERM INT HUP
    run_log "FAILED: $1"
    if [ "$DRY_RUN" -eq 0 ]; then show_notice "$1 Log: $LOG"; fi
    exit 1
}

# Is this pid a run of this script (and not a process that reused its number)? Its command line must hold the path of the
# run.sh that took the lock (recorded in the lock; this copy's own path if it isn't there yet).
runner_alive() {
    local command runner
    runner=$(cat "$LOCK/runner" 2> /dev/null)
    command=$(ps -p "$1" -o command= 2> /dev/null)
    case "$command" in
        *"${runner:-$SELF}"*) return 0 ;;
        *) return 1 ;;
    esac
}

# Is the claude an earlier, killed run could not stop (recorded in the lock) still the same live process?
survivor_alive() {
    local pid command
    pid=$(cat "$LOCK/survivor" 2> /dev/null)
    [ -n "$pid" ] || return 1
    command=$(ps -p "$pid" -o command= 2> /dev/null)
    [ -n "$command" ] && [ "$command" = "$(cat "$LOCK/survivor.command" 2> /dev/null)" ]
}

# One run at a time (macOS has no flock): mkdir is atomic. A holder is a live run.sh or a surviving claude; a lock with no pid
# yet is a run that is starting, unless the folder is old. A stale lock is moved aside first, which only one of two racers can
# do, and put back if what was moved is not the lock that was judged stale.
take_lock() {
    local holder aside
    if mkdir "$LOCK" 2> /dev/null; then return 0; fi
    holder=$(cat "$LOCK/pid" 2> /dev/null)
    if survivor_alive; then
        HOLDER_NOTE="claude $(cat "$LOCK/survivor") from an earlier run, which could not be stopped,"
        return 1
    elif [ -z "$holder" ]; then
        if [ -d "$LOCK" ] && [ -z "$(find "$LOCK" -maxdepth 0 -mmin +1 2> /dev/null)" ]; then HOLDER_NOTE='a run that is starting'; return 1; fi
    elif runner_alive "$holder"; then
        HOLDER_NOTE="run $holder"
        return 1
    fi
    aside="$LOCK.stale.$$"
    if mv "$LOCK" "$aside" 2> /dev/null; then
        if [ "$(cat "$aside/pid" 2> /dev/null)" != "$holder" ]; then
            # Put it back only if the place is still free; a lock taken meanwhile wins and the moved copy is dropped.
            if mkdir "$LOCK" 2> /dev/null; then cp -R "$aside/." "$LOCK/" 2> /dev/null; fi
            rm -rf "$aside"
            HOLDER_NOTE='another run that just took the lock'
            return 1
        fi
        rm -rf "$aside"
    fi
    if mkdir "$LOCK" 2> /dev/null; then return 0; fi
    HOLDER_NOTE='another run that took the lock'
    return 1
}

if ! take_lock; then
    echo "$(date +%Y-%m-%dT%H:%M:%S) skipped: $HOLDER_NOTE holds $LOCK" >> "$STATE_DIR/skipped.log"
    if [ "$DRY_RUN" -eq 0 ]; then show_notice "Today's refresh was skipped: $HOLDER_NOTE still holds the lock. See $STATE_DIR/skipped.log"; fi
    exit 0
fi
LOCK_OWNED=1
echo "$SELF" > "$LOCK/runner" && echo $$ > "$LOCK/pid" || { echo "Could not write $LOCK (another run took it)." >&2; LOCK_OWNED=0; exit 1; }

# A run killed hard (power loss, SIGKILL) never removed its copied credentials: clear every leftover worktree's.
for leftover in "$REPO-worktrees"/wow-daily-*; do
    if [ -d "$leftover" ]; then remove_secrets "$leftover"; fi
done

# A run killed from outside (reboot, sleep, the timeout) never got to report itself.
previous=$(ls "$LOG_DIR"/*.log 2> /dev/null | sort | tail -n 1)
if [ "$DRY_RUN" -eq 0 ] && [ -n "$previous" ] && ! grep -Eq ' (done|FAILED): ' "$previous"; then
    show_notice "The previous run never finished. Log: $previous"
fi

run_log "start repo=$REPO worktree=$WORKTREE dryRun=$DRY_RUN"

git -C "$REPO" fetch --quiet origin main >> "$LOG" 2>&1 || stop_run 'git fetch failed.'
git -C "$REPO" worktree add --quiet --detach "$WORKTREE" origin/main >> "$LOG" 2>&1 || stop_run 'Could not create the worktree.'
WORKTREE_MADE=1

# The agent runs the copy install.sh made, so a change to run.sh (the MGA_UNATTENDED guard below, for one) reaches this Mac
# only when install.sh is run again. A copy that differs from origin/main's stops here instead of running out of date.
CURRENT="$WORKTREE/$APP/scripts/wow_refresh/daily/run.sh"
[ -f "$CURRENT" ] || stop_run 'run.sh is missing on origin/main.'
OWN_HASH=$(shasum -a 256 "$SELF" 2> /dev/null | cut -d' ' -f1)
CURRENT_HASH=$(shasum -a 256 "$CURRENT" 2> /dev/null | cut -d' ' -f1)
if [ -z "$OWN_HASH" ] || [ -z "$CURRENT_HASH" ]; then stop_run 'Could not hash run.sh (shasum failed), so it cannot be compared with origin/main.'; fi
if [ "$OWN_HASH" != "$CURRENT_HASH" ]; then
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
# The game's caches come from scripts/wow_client_paths.py (the Mac install, or the Windows one); WOW_FOREVER_*_CACHE overrides them.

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
    CLAUDE_PID=$!
    deadline=$(( $(date +%s) + TIMEOUT_SECONDS ))
    while kill -0 "$CLAUDE_PID" 2> /dev/null; do
        if [ "$(date +%s)" -ge "$deadline" ]; then
            stop_run "claude ran past $((TIMEOUT_SECONDS / 60)) minutes and was stopped; check for an open or merged PR."
        fi
        sleep 1
    done
    wait "$CLAUDE_PID"
    code=$?
    CLAUDE_PID=''
    cat "$OUT_FILE" "$ERR_FILE" >> "$LOG" 2> /dev/null
    last=$(cat "$OUT_FILE" "$ERR_FILE" 2> /dev/null | grep -E '^RESULT: (nothing-new|shipped|left-open|failed)[[:space:]]*$' | tail -n 1)
    if [ "$code" -eq 0 ] && [ -n "$last" ]; then RESULT=$(echo "$last" | sed -E 's/^RESULT:[[:space:]]*//; s/[[:space:]]+$//'); fi
    run_log "claude exited $code, result=$RESULT"
fi

# A worktree with unfinished work is kept for a person; the exit trap takes the credentials out of it.
dirty=$(git -C "$WORKTREE" status --porcelain) || stop_run "git status failed; kept $WORKTREE."
if [ "$RESULT" = 'nothing-new' ] && [ -n "$dirty" ] && [ "$DRY_RUN" -eq 0 ]; then RESULT='failed'; fi
if { [ "$RESULT" = 'nothing-new' ] || [ "$RESULT" = 'shipped' ]; } && [ -z "$dirty" ]; then
    git -C "$REPO" worktree remove --force "$WORKTREE" >> "$LOG" 2>&1 || stop_run "Could not remove $WORKTREE."
else
    remove_secrets "$WORKTREE"
    run_log "kept $WORKTREE"
fi

find "$LOG_DIR" -type f -mtime +30 -delete 2> /dev/null

if [ "$RESULT" = 'left-open' ] && [ "$DRY_RUN" -eq 0 ]; then show_notice "A refresh PR is waiting for you. Log: $LOG"; fi
if [ "$RESULT" = 'failed' ]; then stop_run 'The run failed.'; fi
run_log "done: $RESULT"
