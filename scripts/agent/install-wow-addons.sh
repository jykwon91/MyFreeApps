#!/usr/bin/env bash
# Install the MGA WoW addons from a git ref (default origin/main) into the
# game's AddOns folder. Writes only files that differ, and keeps the installed
# MGAPrices/Data.lua (the hourly updater owns it) and MGADungeonQuests/BisLists.lua
# (the player's BiS lists, packed by the site's download; the repo's copy has
# none, so it's written only when missing). Deletes only files the repo once
# shipped in that addon folder and has since removed (a stale Bindings.xml keeps
# loading otherwise); anything else in the folder is left alone. Says whether a
# /reload is enough or the game needs a full restart (a changed .toc, which the
# game reads only at start, or a removed file).
#
#   scripts/agent/install-wow-addons.sh [Addon ...]        (default: every addon)
#   WOW_ADDONS=<AddOns dir>  REF=<git ref>  to override.
# Default AddOns folder: macOS /Applications/World of Warcraft/_forever_/..., Windows (Git Bash)
# /d/World of Warcraft/_forever_/... (same roots as backend/scripts/wow_client_paths.py).
set -euo pipefail

case "$(uname -s)" in
  Darwin) default_addons="/Applications/World of Warcraft/_forever_/Interface/AddOns" ;;
  MINGW* | MSYS* | CYGWIN*) default_addons="/d/World of Warcraft/_forever_/Interface/AddOns" ;;
  *) default_addons="" ;;
esac
addons_dir="${WOW_ADDONS:-$default_addons}"
[ -n "$addons_dir" ] || { echo "no default AddOns folder on $(uname -s); set WOW_ADDONS" >&2; exit 1; }
ref="${REF:-origin/main}"
src="apps/mygamingassistant/frontend/addon"
root="$(git rev-parse --show-toplevel)"
[ -d "$addons_dir" ] || { echo "no AddOns folder at $addons_dir" >&2; exit 1; }
[ "$ref" != "origin/main" ] || git -C "$root" fetch -q origin main

if [ $# -gt 0 ]; then
  names=("$@")
else
  names=()
  while IFS= read -r p; do names+=("${p##*/}"); done < <(git -C "$root" ls-tree --name-only "$ref" "$src/")
fi

changed=0
restart=0
for a in "${names[@]}"; do
  files="$(git -C "$root" ls-tree --name-only "$ref" "$src/$a/" | sed "s|.*/||")"
  # Only a folder with a .toc is an addon.
  printf '%s\n' "$files" | grep -q '\.toc$' || continue
  mkdir -p "$addons_dir/$a"
  for f in $files; do
    [ "$a/$f" != "MGAPrices/Data.lua" ] || continue
    dest="$addons_dir/$a/$f"
    [ "$a/$f" != "MGADungeonQuests/BisLists.lua" ] || [ ! -f "$dest" ] || continue
    if [ -f "$dest" ] && git -C "$root" show "$ref:$src/$a/$f" | cmp -s - "$dest"; then continue; fi
    case "$f" in *.toc) restart=1 ;; esac
    git -C "$root" show "$ref:$src/$a/$f" > "$dest"
    echo "updated $a/$f"
    changed=$((changed + 1))
  done
  # Files this folder shipped once and no longer does.
  while IFS= read -r gone; do
    f="${gone##*/}"
    [ -n "$f" ] && [ "$a/$f" != "MGAPrices/Data.lua" ] || continue
    printf '%s\n' "$files" | grep -qxF "$f" && continue
    [ -f "$addons_dir/$a/$f" ] || continue
    rm -- "$addons_dir/$a/$f"
    echo "removed $a/$f"
    changed=$((changed + 1))
    restart=1
  done < <(git -C "$root" log --format= --name-only --diff-filter=D "$ref" -- "$src/$a/" | sort -u)
done

if [ "$changed" = 0 ]; then echo "addons already up to date"
elif [ "$restart" = 1 ]; then echo "$changed files updated; a changed .toc or a removed file means a full game restart"
else echo "$changed files updated; /reload in game"
fi
