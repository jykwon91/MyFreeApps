#!/usr/bin/env bash
# Create a worktree for one PR, branched from fresh origin/main, with the main
# checkout's node_modules linked in so vitest/tsc run without an `npm ci`. The
# workspace packages link to the worktree's own copies, so tests run its code.
#
#   scripts/agent/worktree-new.sh <name> [branch]     (branch defaults to feature/<name>)
#
# Prints the worktree path on the last line. Remove it with worktree-remove.sh,
# which unlinks node_modules first so the main checkout's copy is never touched.
set -euo pipefail

name="${1:?usage: worktree-new.sh <name> [branch]}"
branch="${2:-feature/$name}"
main="$(git rev-parse --path-format=absolute --git-common-dir)/.."
main="$(cd "$main" && pwd)"
dest="$(dirname "$main")/$(basename "$main")-worktrees/$name"

git -C "$main" fetch -q origin main
git -C "$main" worktree add -q -b "$branch" "$dest" origin/main
[ "$(git -C "$dest" branch --show-current)" = "$branch" ] || { echo "worktree is not on $branch" >&2; exit 1; }

link() {
  if [ -n "${WINDIR:-}" ] && [ -f "$1" ]; then
    cp "$1" "$2"
  elif [ -n "${WINDIR:-}" ]; then
    # Without the exclusion MSYS rewrites /J into a path.
    MSYS2_ARG_CONV_EXCL="*" cmd /c mklink /J "$(cygpath -w "$2")" "$(cygpath -w "$1")" >/dev/null
  else
    ln -s "$1" "$2"
  fi
}

# The root node_modules is a folder of its own: each entry links to the main checkout's, except the
# workspace packages (@platform/*, each app's api-client, ...), which link to this worktree's copies.
# Linked whole, they would resolve to the main checkout's packages, and tests would run its code.
main_nm="$main/node_modules"
if [ -d "$main_nm" ]; then
  workspaces="$(node -e '
    const packages = require(process.argv[1]).packages;
    for (const [key, entry] of Object.entries(packages)) {
      if (entry.link && /^node_modules\/(@[^/]+\/)?[^/]+$/.test(key)) console.log(key.slice("node_modules/".length) + "\t" + entry.resolved);
    }' "$main_nm/.package-lock.json")"
  is_workspace() { printf '%s\n' "$workspaces" | cut -f1 | grep -qxF "$1"; }
  mkdir "$dest/node_modules"
  for entry in "$main_nm"/* "$main_nm"/.[!.]*; do
    [ -e "$entry" ] || continue
    name="${entry##*/}"
    if [[ "$name" == @* ]] && printf '%s\n' "$workspaces" | grep -q "^$name/"; then
      mkdir "$dest/node_modules/$name"
      for member in "$entry"/*; do
        is_workspace "$name/${member##*/}" || link "$member" "$dest/node_modules/$name/${member##*/}"
      done
    elif ! is_workspace "$name"; then
      link "$entry" "$dest/node_modules/$name"
    fi
  done
  printf '%s\n' "$workspaces" | while IFS=$'\t' read -r name dir; do
    [ -n "$name" ] && link "$dest/$dir" "$dest/node_modules/$name"
  done
fi

# Every other node_modules in the main checkout that sits next to a package.json.
for nm in "$main"/node_modules "$main"/packages/*/node_modules "$main"/apps/*/*/node_modules; do
  [ -d "$nm" ] || continue
  rel="${nm#"$main"/}"
  target="$dest/$rel"
  [ -e "$target" ] || [ ! -d "$(dirname "$target")" ] || link "$nm" "$target"
done

echo "$dest"
