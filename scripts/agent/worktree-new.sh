#!/usr/bin/env bash
# Create a worktree for one PR, branched from fresh origin/main, with the main
# checkout's node_modules linked in so vitest/tsc run without an `npm ci`. The
# workspace packages link to the worktree's own copies, so tests run its code.
#
#   scripts/agent/worktree-new.sh <name> [branch] [--install]     (branch defaults to feature/<name>)
#
# --install gives the worktree its own `npm ci` instead of links, for a branch that adds or changes a
# workspace (a new app, a dependency). Never run npm in a linked worktree: through the links it renames
# the main checkout's packages.
#
# Prints the worktree path on the last line. Remove it with worktree-remove.sh,
# which unlinks node_modules first so the main checkout's copy is never touched.
set -euo pipefail

usage() { echo "usage: worktree-new.sh <name> [branch] [--install]" >&2; exit 2; }
install=false
name=""
branch=""
for arg in "$@"; do
  case "$arg" in
    --install) install=true ;;
    -*) usage ;;
    *) if [ -z "$name" ]; then name="$arg"; elif [ -z "$branch" ]; then branch="$arg"; else usage; fi ;;
  esac
done
[ -n "$name" ] || usage
branch="${branch:-feature/$name}"
# Asked of git, so that on Windows it is C:/..., which git, node and Python all read; bash's /c/... isn't.
main="$(cd "$(git rev-parse --path-format=absolute --git-common-dir)/.." && git rev-parse --show-toplevel)"
dest="$(dirname "$main")/$(basename "$main")-worktrees/$name"

# The npm workspace packages (@platform/*, each app's api-client, ...) as "name<TAB>dir" lines, read
# before the worktree exists so a missing or unreadable lockfile stops here with nothing to clean up.
main_nm="$main/node_modules"
workspaces=""
if [ "$install" = false ] && [ -d "$main_nm" ]; then
  [ -f "$main_nm/.package-lock.json" ] ||
    { echo "$main has no npm install to link; run npm ci there, or pass --install" >&2; exit 1; }
  # Read from inside node_modules, so no path is passed. The exclusion stops MSYS rewriting the script.
  workspaces="$(cd "$main_nm" && MSYS2_ARG_CONV_EXCL="*" node -e '
    const packages = require("./.package-lock.json").packages;
    for (const [key, entry] of Object.entries(packages)) {
      if (!entry.link || !/^node_modules\/(@[^/]+\/)?[^/]+$/.test(key)) continue;
      if (entry.resolved.split("/").includes("..")) throw new Error(`${key} links outside the repo: ${entry.resolved}`);
      console.log(key.slice("node_modules/".length) + "\t" + entry.resolved);
    }')"
fi
NL=$'\n'
names="$NL$(printf '%s\n' "$workspaces" | cut -f1)$NL"
is_workspace() { case "$names" in *"$NL$1$NL"*) return 0 ;; *) return 1 ;; esac; }
has_workspace_in() { case "$names" in *"$NL$1/"*) return 0 ;; *) return 1 ;; esac; }

git -C "$main" fetch -q origin main
git -C "$main" worktree add -q -b "$branch" "$dest" origin/main
[ "$(git -C "$dest" branch --show-current)" = "$branch" ] || { echo "worktree is not on $branch" >&2; exit 1; }
# Turns on the tracked pre-push checks for every worktree of this clone.
[ ! -f "$dest/scripts/install-hooks.sh" ] || (cd "$dest" && bash scripts/install-hooks.sh >&2)

if [ "$install" = true ]; then
  npm_ok=true
  (cd "$dest" && npm ci --no-audit --no-fund >&2) || npm_ok=false
  # worktree-remove.sh reads this. It lives in the worktree's git folder, which `npm ci` doesn't empty.
  touch "$(git -C "$dest" rev-parse --absolute-git-dir)/own-install"
  [ "$npm_ok" = true ] || { echo "npm ci failed in $dest; fix it and run npm ci there again" >&2; exit 1; }
  echo "$dest"
  exit 0
fi

link() {
  # A file is copied (in practice only node_modules/.package-lock.json): npm rewrites it even with
  # --package-lock-only, and through a link it would write the main checkout's.
  if [ -f "$1" ]; then
    cp "$1" "$2"
  elif [ -n "${WINDIR:-}" ]; then
    # Without the exclusion MSYS rewrites /J into a path.
    MSYS2_ARG_CONV_EXCL="*" cmd /c mklink /J "$(cygpath -w "$2")" "$(cygpath -w "$1")" >/dev/null
  else
    ln -s "$1" "$2"
  fi
}

# The root node_modules is a folder of its own: each entry links to the main checkout's, except the
# workspace packages, which link to this worktree's copies. Linked whole, they would resolve to the
# main checkout's packages, and tests would run its code. A scope holding a workspace package is a
# folder too; any other scope is one link.
if [ -d "$main_nm" ]; then
  mkdir "$dest/node_modules"
  for entry in "$main_nm"/* "$main_nm"/.[!.]*; do
    [ -e "$entry" ] || continue
    pkg="${entry##*/}"
    if [[ "$pkg" == @* ]] && has_workspace_in "$pkg"; then
      mkdir "$dest/node_modules/$pkg"
      for member in "$entry"/* "$entry"/.[!.]*; do
        [ -e "$member" ] || continue
        is_workspace "$pkg/${member##*/}" || link "$member" "$dest/node_modules/$pkg/${member##*/}"
      done
    elif ! is_workspace "$pkg"; then
      link "$entry" "$dest/node_modules/$pkg"
    fi
  done
  while IFS=$'\t' read -r pkg dir; do
    [ -n "$pkg" ] || continue
    if [ -d "$dest/$dir" ]; then
      # A scope main's node_modules doesn't have yet (a workspace added since its last install) has no folder.
      mkdir -p "$(dirname "$dest/node_modules/$pkg")"
      link "$dest/$dir" "$dest/node_modules/$pkg"
    else
      echo "warning: workspace $pkg ($dir) isn't on this branch; not linked" >&2
    fi
  done <<< "$workspaces"
fi

# Every other node_modules in the main checkout that sits next to a package.json.
for nm in "$main"/packages/*/node_modules "$main"/apps/*/*/node_modules; do
  [ -d "$nm" ] || continue
  rel="${nm#"$main"/}"
  target="$dest/$rel"
  [ -e "$target" ] || [ ! -d "$(dirname "$target")" ] || link "$nm" "$target"
done

echo "$dest"
