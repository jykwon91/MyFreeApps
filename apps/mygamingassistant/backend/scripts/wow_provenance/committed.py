"""The committed version of a generated file, even when the working copy was deleted."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path
from typing import Any

# What git says when HEAD has no such path (or, in a repo with no commits yet, no HEAD at all). Anything else is a failure.
NOT_IN_HEAD = ("exists on disk, but not in 'HEAD'", "does not exist in 'HEAD'", "bad revision", "unknown revision", "invalid object name")


def committed_json(path: Path) -> dict[str, Any] | None:
    """The file's JSON, from disk, or from the last commit when a tracked file is missing from disk (deleting it must not
    skip the checks that compare a new answer with the committed one). None only when git says the file is not in HEAD, so a
    file that was never committed has its first write; any other git failure raises rather than skip the comparison."""
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    folder = next(parent for parent in path.parents if parent.is_dir())
    relative = path.relative_to(folder).as_posix()
    try:
        shown = subprocess.run(
            ["git", "show", f"HEAD:./{relative}"], cwd=folder, capture_output=True, text=True, encoding="utf-8", check=False,
        )
    except FileNotFoundError as error:
        raise SystemExit(f"git is not on PATH, so the committed {path.name} can't be compared with the new answer") from error
    if shown.returncode == 0:
        return json.loads(shown.stdout)
    if any(phrase in shown.stderr for phrase in NOT_IN_HEAD):
        return None
    raise SystemExit(f"git could not read HEAD:{relative} in {folder} (exit {shown.returncode}): {shown.stderr.strip()[:300]}")
