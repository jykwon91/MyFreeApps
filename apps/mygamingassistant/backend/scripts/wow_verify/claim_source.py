"""One generated data file (or set of shards) whose item facts are checked."""
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Any

#: Item id -> field -> the value the site shows.
Claims = dict[int, dict[str, Any]]


@dataclass(frozen=True)
class ClaimSource:
    #: Names its manifest: ``data/verification/{key}.json``.
    key: str
    #: The files it reads, relative to the WoW data folder.
    files: Callable[[Path], list[Path]]
    claims: Callable[[list[dict[str, Any]]], Claims]
