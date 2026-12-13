"""Directory links as the worktree scripts and npm make them: junctions on Windows, symlinks elsewhere.

Windows symlinks need a privilege most accounts don't have; junctions don't.
"""
import os
import sys
from pathlib import Path


def link_dir(link: Path, target: Path) -> None:
    """Make `link` point at the folder `target`, which may be given relative to the link's folder."""
    if sys.platform == "win32":
        import _winapi

        _winapi.CreateJunction(os.path.normpath(link.parent / target), str(link))
    else:
        link.symlink_to(target)


def is_link(path: Path) -> bool:
    # Path.is_symlink() is False for a junction.
    return path.is_symlink() or (sys.platform == "win32" and os.path.isjunction(path))
