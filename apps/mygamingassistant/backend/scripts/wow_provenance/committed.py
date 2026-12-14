"""The committed version of a generated file, even when the working copy was deleted."""
from __future__ import annotations

import json
import subprocess
from pathlib import Path
from typing import Any


def committed_json(path: Path) -> dict[str, Any] | None:
    """The file's JSON, from disk, or from the last commit when a tracked file is missing from disk (deleting it must not
    skip the checks that compare a new answer with the committed one). None for a file that never existed: its first write."""
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    try:
        shown = subprocess.run(
            ["git", "show", f"HEAD:./{path.name}"], cwd=path.parent, capture_output=True, text=True, check=False,
        )
    except (FileNotFoundError, NotADirectoryError):
        return None
    return json.loads(shown.stdout) if shown.returncode == 0 else None
