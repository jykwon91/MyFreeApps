#!/bin/bash
# Registers (or updates) the daily "MGA WoW data refresh" launchd agent for the current user on macOS.
# Re-run it after run.sh changes: the agent runs a copy, because the primary checkout may be parked on an
# older commit. prompt.md is read from origin/main on every run.
#
# By default this only PRINTS what it would do. Nothing is written or loaded until --apply.
#   bash install.sh [--repo <MyFreeApps checkout>] [--at 06:00]            # show the plan
#   bash install.sh [--repo <MyFreeApps checkout>] [--at 06:00] --apply    # copy run.sh, write the plist, load it
#   bash install.sh --uninstall [--apply]                                  # show / do the removal (logs are kept)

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
while [ $# -gt 0 ]; do
    case "$1" in
        --repo) REPO=$(cd "$2" && pwd) || exit 2; shift 2 ;;
        --at) AT="$2"; shift 2 ;;
        --apply) APPLY=1; shift ;;
        --uninstall) UNINSTALL=1; shift ;;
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
        "$@"
    else
        echo "would run: $*"
    fi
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

if [ "$UNINSTALL" -eq 1 ]; then
    if [ "$APPLY" -eq 1 ]; then launchctl bootout "$DOMAIN/$LABEL" 2> /dev/null; else echo "would run: launchctl bootout $DOMAIN/$LABEL"; fi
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
do_step cp "$HERE/run.sh" "$RUNNER"
do_step chmod 755 "$RUNNER"
if [ "$APPLY" -eq 1 ]; then
    plist_text > "$PLIST" || exit 1
    echo "+ wrote $PLIST"
    # Unload a previous copy so the new plist and runner take effect.
    launchctl bootout "$DOMAIN/$LABEL" 2> /dev/null
else
    echo "would write: $PLIST"
    echo "would run: launchctl bootout $DOMAIN/$LABEL (if loaded)"
fi
do_step launchctl bootstrap "$DOMAIN" "$PLIST"
