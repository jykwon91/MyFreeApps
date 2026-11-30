#!/usr/bin/env bash
# Run CI's Python lint (ci-python-lint.yml) on just the .py files this branch
# changes against origin/main, committed or not. Same ruff version, same rule
# selection, same paths as CI, read from the workflow so they can't drift.
#
#   scripts/agent/lint-changed.sh [repo or worktree path]
set -euo pipefail

cd "${1:-.}"
cd "$(git rev-parse --show-toplevel)"

workflow=.github/workflows/ci-python-lint.yml
version=$(sed -n 's/.*pip install ruff==\([0-9.]*\).*/\1/p' "$workflow" | head -1)
select=$(sed -n 's/^[[:space:]]*ruff check --select \([A-Z0-9,]*\).*/\1/p' "$workflow" | head -1)
[ -n "$version" ] && [ -n "$select" ] || { echo "can't read the ruff pin or --select from $workflow" >&2; exit 2; }

# The paths CI lints: the indented lines after `ruff check`, up to the first line without a trailing backslash.
paths=()
while IFS= read -r p; do
  paths+=("$p")
done < <(awk '
  /^[ \t]*ruff check --select/ { on = 1; next }
  on {
    more = ($0 ~ /\\[ \t]*$/)
    gsub(/^[ \t]+|[ \t\\]+$/, "")
    if ($0 != "") print
    if (!more) exit
  }' "$workflow")
[ "${#paths[@]}" -gt 0 ] || { echo "can't read the linted paths from $workflow" >&2; exit 2; }

files=()
while IFS= read -r f; do
  [ -f "$f" ] || continue
  for p in "${paths[@]}"; do
    case "$f" in "$p"/*) files+=("$f"); break ;; esac
  done
done < <( { git diff --name-only origin/main...HEAD; git diff --name-only HEAD; git ls-files --others --exclude-standard; } | grep '\.py$' | sort -u )

echo "ruff $version --select $select on ${#files[@]} changed file(s)"
[ "${#files[@]}" -eq 0 ] && exit 0
exec uvx "ruff@$version" check --select "$select" --no-cache "${files[@]}"
