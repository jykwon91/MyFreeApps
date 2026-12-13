#!/usr/bin/env bash
# One-time setup so git uses the in-repo hooks under .githooks/.
# Run after every fresh clone: `bash scripts/install-hooks.sh`
#
# This points git at the repo's .githooks directory instead of the
# default .git/hooks. The hooks are versioned with the rest of the code
# so they update automatically with every pull — no per-developer drift.

set -e

REPO_ROOT="$(git rev-parse --show-toplevel)"
cd "$REPO_ROOT"

git config core.hooksPath .githooks
chmod +x .githooks/* 2>/dev/null || true

# Some tools reset core.hooksPath to the clone's .git/hooks, which silently turns the
# tracked hooks off. A forwarder there keeps pre-push running under either setting.
hooks_dir="$(git rev-parse --path-format=absolute --git-common-dir)/hooks"
shim="$hooks_dir/pre-push"
marker="myfreeapps-pre-push-forwarder"
if [ -e "$shim" ] && ! grep -q "$marker" "$shim"; then
  echo "$shim already holds a hook this script didn't write; move it aside and run this again." >&2
  exit 1
fi
mkdir -p "$hooks_dir"
cat > "$shim" <<EOF
#!/bin/sh
# $marker: written by scripts/install-hooks.sh. Runs the pushing worktree's tracked hook.
hook="\$(git rev-parse --show-toplevel)/.githooks/pre-push"
[ -f "\$hook" ] || exit 0
exec sh "\$hook" "\$@"
EOF
chmod +x "$shim"

echo "✓ git hooks installed (core.hooksPath = .githooks)"
echo "  Bypass any hook with --no-verify if you need to."
