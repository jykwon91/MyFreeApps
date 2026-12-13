#!/usr/bin/env bash
# Remove a worktree made by worktree-new.sh: unlink its node_modules links (the
# link only, never the main checkout's folder; the root node_modules is a folder
# of links, removed link by link; a --install worktree has none), then remove the worktree and, when
# every commit on it is in origin/main or in a merged PR, the local branch. main is never deleted.
# A worktree that is locked or has uncommitted changes is left as it is, unless --force.
#
#   scripts/agent/worktree-remove.sh <name or path> [--force]
set -euo pipefail

usage() { echo "usage: worktree-remove.sh <name or path> [--force]" >&2; exit 2; }
force=false
arg=""
for a in "$@"; do
  case "$a" in
    --force) force=true ;;
    -*) usage ;;
    *) [ -z "$arg" ] || usage; arg="$a" ;;
  esac
done
[ -n "$arg" ] || usage
# Both paths are asked of git, to compare with what `git worktree list` prints (on Windows, C:/... not /c/...).
main="$(cd "$(git rev-parse --path-format=absolute --git-common-dir)/.." && git rev-parse --show-toplevel)"
if [ -d "$arg" ]; then dest="$arg"; else dest="$(dirname "$main")/$(basename "$main")-worktrees/$arg"; fi
[ -d "$dest" ] || { echo "no worktree at $dest" >&2; exit 1; }
not_ours() { echo "$dest isn't one of this repo's worktrees" >&2; exit 1; }
# A folder inside a checkout answers with that checkout's top, so only a top itself is accepted.
prefix="$(git -C "$dest" rev-parse --show-prefix 2>/dev/null)" && [ -z "$prefix" ] || not_ours
dest="$(git -C "$dest" rev-parse --show-toplevel)"
[ "$dest" != "$main" ] || { echo "$dest is the main checkout, not a worktree" >&2; exit 1; }
git -C "$main" worktree list --porcelain | grep -qxF "worktree $dest" || not_ours
branch="$(git -C "$dest" branch --show-current)"

# Checked before anything is unlinked, so a refusal leaves the worktree as it was.
if [ "$force" = false ]; then
  [ ! -f "$(git -C "$dest" rev-parse --absolute-git-dir)/locked" ] ||
    { echo "$dest is locked (git worktree lock); pass --force to remove it anyway" >&2; exit 1; }
  # Untracked files are asked for by name: a status.showUntrackedFiles=no config would hide them.
  changes="$(git -C "$dest" status --porcelain --untracked-files=normal)"
  [ -z "$changes" ] ||
    { printf '%s\n' "$changes" "$dest has uncommitted changes (above); commit them, or pass --force to delete them" >&2; exit 1; }
fi

unlink_nm() {
  if [ -n "${WINDIR:-}" ]; then
    # rmdir on a junction removes the junction, not what it points at.
    MSYS2_ARG_CONV_EXCL="*" cmd /c rmdir "$(cygpath -w "$1")"
  else
    unlink "$1"
  fi
}

is_link() {
  [ -L "$1" ] || { [ -n "${WINDIR:-}" ] && [ -d "$1" ] && fsutil reparsepoint query "$(cygpath -w "$1")" >/dev/null 2>&1; }
}

# Caches tools write into the worktree's own root node_modules when they run there (Vite's
# config bundle and dep optimizer). They hold nothing of the main checkout's, so they are deleted.
TOOL_CACHES=(.vite .vite-temp)

is_tool_cache() {
  local name
  for name in "${TOOL_CACHES[@]}"; do [ "${1##*/}" = "$name" ] && return 0; done
  return 1
}

# The root node_modules worktree-new.sh builds: links, scope folders of links, a copied lockfile, and
# tool caches. Every other entry goes through unlink_nm, which refuses a real folder (unlink on a
# directory, rmdir on a non-empty one), so anything unexpected stops the removal instead of being emptied.
unlink_folder() {
  local entry
  for entry in "$1"/* "$1"/.[!.]*; do
    [ -e "$entry" ] || [ -L "$entry" ] || continue
    if [ "$2" = root ] && [[ "${entry##*/}" == @* ]] && [ -d "$entry" ] && ! is_link "$entry"; then
      unlink_folder "$entry" scope
    elif [ "${entry##*/}" = .package-lock.json ] && [ -f "$entry" ] && ! [ -L "$entry" ]; then
      rm "$entry"
    elif [ "$2" = root ] && is_tool_cache "$entry" && [ -d "$entry" ] && ! is_link "$entry"; then
      rm -r "$entry"
    else
      unlink_nm "$entry"
    fi
  done
  rmdir "$1"
}

# A worktree-new.sh --install worktree has its own install: its root node_modules is real packages, not
# links, so only stray links are unlinked. git worktree remove deletes the rest without following links.
own_install=false
[ ! -f "$(git -C "$dest" rev-parse --absolute-git-dir)/own-install" ] || own_install=true
for nm in "$dest"/node_modules "$dest"/packages/*/node_modules "$dest"/apps/*/*/node_modules; do
  if is_link "$nm"; then
    unlink_nm "$nm"
  elif [ "$own_install" = false ] && [ "$nm" = "$dest/node_modules" ] && [ -d "$nm" ]; then
    unlink_folder "$nm" root
  fi
done

# Without core.longpaths, Git for Windows can't delete past 260 characters ("Filename too long"),
# and it unregisters the worktree anyway, leaving the folder behind. Other systems ignore it.
git -C "$main" -c core.longpaths=true worktree remove -f -f "$dest"
# Git for Windows leaves junctions (how npm links workspaces there) and the folders holding them, and
# still exits 0. find doesn't follow a link, and rm without -r removes only the link.
if [ -d "$dest" ]; then
  find "$dest" -type l -exec rm {} \;
  find "$dest" -depth -type d -empty -delete
fi
[ ! -e "$dest" ] || { echo "could not delete all of $dest" >&2; exit 1; }
git -C "$main" worktree prune

[ -n "$branch" ] || exit 0
[ "$branch" != main ] || { echo "kept branch main"; exit 0; }
in_history_of() { git -C "$main" merge-base --is-ancestor "$branch" "$1" 2>/dev/null; }
merged=false
if in_history_of origin/main; then
  merged=true
else
  # A merged PR vouches only for the commits it had: a reused branch name can hold newer ones.
  heads="$(gh pr list --head "$branch" --state merged --json headRefOid --jq '.[].headRefOid')" ||
    echo "couldn't ask GitHub whether $branch's PR merged" >&2
  for head in $heads; do
    if in_history_of "$head"; then merged=true; fi
  done
fi
if [ "$merged" = true ]; then
  git -C "$main" branch -D "$branch" >/dev/null && echo "deleted branch $branch"
else
  echo "kept branch $branch (not merged)"
fi
