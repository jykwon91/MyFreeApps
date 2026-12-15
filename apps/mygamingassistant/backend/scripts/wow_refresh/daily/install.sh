#!/bin/bash
# Registers (or updates) the daily "MGA WoW data refresh" launchd agent for the current user on macOS.
# Re-run it after run.sh changes: the agent runs a copy, because the primary checkout may be parked on an
# older commit. prompt.md is read from origin/main on every run.
#
# By default this only PRINTS what it would do. Nothing is written or loaded until --apply.
#   bash install.sh [--repo <MyFreeApps checkout>] [--at 06:00]            # show the plan
#   bash install.sh [--repo <MyFreeApps checkout>] [--at 06:00] --apply    # copy run.sh, write the plist, load it
#   bash install.sh --uninstall [--apply]                                  # show / do the removal (logs are kept)
# --apply refuses to replace or unload the agent while a run is in progress, unless --force.

LABEL='org.myfreeapps.mga-wow-refresh'
STATE_DIR="$HOME/Library/Application Support/MGAWowRefresh"
RUNNER="$STATE_DIR/run.sh"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
HERE=$(cd "$(dirname "$0")" && pwd)
# The primary checkout (not the worktree this script may sit in): runs make their worktrees next to it.
REPO=$(cd "$(git -C "$HERE" rev-parse --path-format=absolute --git-common-dir)/.." && pwd)
AT='06:00'
APPLY=0
UNINSTALL=0
FORCE=0
while [ $# -gt 0 ]; do
    case "$1" in
        --repo) REPO=$(cd "$2" && pwd) || exit 2; shift 2 ;;
        --at) AT="$2"; shift 2 ;;
        --apply) APPLY=1; shift ;;
        --uninstall) UNINSTALL=1; shift ;;
        --force) FORCE=1; shift ;;
        *) echo "Unknown argument: $1" >&2; exit 2 ;;
    esac
done
case "$AT" in
    [0-1][0-9]:[0-5][0-9] | 2[0-3]:[0-5][0-9]) ;;
    *) echo "--at must be HH:MM (24-hour), got: $AT" >&2; exit 2 ;;
esac
HOUR=$((10#${AT%%:*}))
MINUTE=$((10#${AT##*:}))
DOMAIN="gui/$(id -u)"

# Runs the command only with --apply; otherwise prints it.
do_step() {
    if [ "$APPLY" -eq 1 ]; then
        echo "+ $*"
        "$@" || { echo "FAILED: $* (nothing further was changed)" >&2; exit 1; }
    else
        echo "would run: $*"
    fi
}

# Is a run in progress (a live run.sh holds the lock)?
run_in_progress() {
    local holder command
    holder=$(cat "$STATE_DIR/run.lock/pid" 2> /dev/null)
    [ -n "$holder" ] || return 1
    command=$(ps -p "$holder" -o command= 2> /dev/null)
    case "$command" in
        *"$RUNNER"*) return 0 ;;
        *) return 1 ;;
    esac
}

# bootout returns before launchd has dropped the job; bootstrapping too early fails with "Bootstrap failed: 5".
unload_agent() {
    local waited=0
    launchctl bootout "$DOMAIN/$LABEL" 2> /dev/null
    while launchctl print "$DOMAIN/$LABEL" > /dev/null 2>&1; do
        waited=$((waited + 1))
        if [ "$waited" -gt 20 ]; then echo "launchd still has $LABEL loaded after 10 s" >&2; exit 1; fi
        sleep 0.5
    done
}

xml_escape() { sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'; }

plist_text() {
    local runner repo state
    runner=$(printf '%s' "$RUNNER" | xml_escape)
    repo=$(printf '%s' "$REPO" | xml_escape)
    state=$(printf '%s' "$STATE_DIR" | xml_escape)
    cat <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>$LABEL</string>
    <key>ProgramArguments</key>
    <array>
        <string>/bin/bash</string>
        <string>$runner</string>
        <string>--repo</string>
        <string>$repo</string>
    </array>
    <key>StartCalendarInterval</key>
    <dict>
        <key>Hour</key>
        <integer>$HOUR</integer>
        <key>Minute</key>
        <integer>$MINUTE</integer>
    </dict>
    <key>StandardOutPath</key>
    <string>$state/launchd.log</string>
    <key>StandardErrorPath</key>
    <string>$state/launchd.log</string>
</dict>
</plist>
PLIST
}

if [ "$APPLY" -eq 0 ]; then echo "Dry run: nothing is written or loaded. Add --apply to do it."; fi
if run_in_progress; then
    if [ "$APPLY" -eq 1 ] && [ "$FORCE" -eq 0 ]; then
        echo "A refresh run is in progress (see $STATE_DIR/run.lock). Wait for it to finish, or pass --force." >&2
        exit 1
    fi
    echo "Note: a refresh run is in progress."
fi

if [ "$UNINSTALL" -eq 1 ]; then
    if [ "$APPLY" -eq 1 ]; then unload_agent; else echo "would run: launchctl bootout $DOMAIN/$LABEL"; fi
    do_step rm -f "$PLIST"
    echo "Logs and the run.sh copy stay in $STATE_DIR; delete that folder by hand to remove them."
    exit 0
fi

echo "repo:    $REPO"
echo "runner:  $RUNNER (copy of $HERE/run.sh)"
echo "plist:   $PLIST (daily at $AT)"
echo "logs:    $STATE_DIR/logs"
echo
echo "plist contents:"
plist_text
echo

do_step mkdir -p "$STATE_DIR" "$HOME/Library/LaunchAgents"
# Copy beside it and rename into place: a run in progress keeps reading the old file (bash reads scripts incrementally).
do_step cp "$HERE/run.sh" "$RUNNER.tmp"
do_step chmod 755 "$RUNNER.tmp"
do_step mv "$RUNNER.tmp" "$RUNNER"
if [ "$APPLY" -eq 1 ]; then
    plist_text > "$PLIST" || exit 1
    echo "+ wrote $PLIST"
    plutil -lint "$PLIST" > /dev/null || exit 1
    # Unload a previous copy so the new plist and runner take effect.
    unload_agent
else
    echo "would write: $PLIST"
    echo "would run: launchctl bootout $DOMAIN/$LABEL (if loaded)"
fi
do_step launchctl bootstrap "$DOMAIN" "$PLIST"

echo
echo "Smoke test: run it once now and read the log (kickstart -k restarts a run already in progress):"
echo "  launchctl kickstart -k $DOMAIN/$LABEL"
echo "  tail -f \"$STATE_DIR/logs/\"*.log \"$STATE_DIR/launchd.log\""
echo "If the log says \"Operation not permitted\", see 'macOS privacy' in apps/mygamingassistant/docs/wow-forever-refresh.md."
