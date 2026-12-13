"""What Blizzard's item API said about a set of items."""
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class ItemAnswers:
    #: ``1.60.1.70399``: the static data build that answered.
    api_build: str
    #: Item id -> ``/data/wow/item/{id}`` body; None where the API answered 404.
    items: dict[int, dict[str, Any] | None]
