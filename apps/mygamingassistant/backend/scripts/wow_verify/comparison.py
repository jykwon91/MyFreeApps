"""How one source's claims compare with the item API's answers."""
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class Comparison:
    #: Item ids the API answered 404 for.
    missing: list[int]
    #: Item id -> field -> [what the site shows, what the API says].
    differs: dict[int, dict[str, list[Any]]]
