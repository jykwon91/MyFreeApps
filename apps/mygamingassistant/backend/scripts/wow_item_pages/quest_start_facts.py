"""What decides how a quest with no World Map giver starts (``quest_starts.quest_start`` reads it)."""
from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass

# [kind, via, instance, zone, subzone, x, y]: where an item that starts a quest comes from (``START_ITEM_*``).
StarterPlace = tuple[str, str, int | None, int | None, str, float | None, float | None]


@dataclass(frozen=True)
class QuestStartFacts:
    """cmangos facts by target key (``npc:3981``, ``object:179551``, ``item:18360``)."""

    # The Classic name of every creature, object and item.
    names: Mapping[str, str]
    # The one dungeon or raid every spawn of a creature or object is in.
    inside: Mapping[str, int]
    # The world event a creature or object only comes out for, when every spawn of it is an event's.
    events: Mapping[str, str]
    # Where each item that starts a quest comes from, when anything says.
    starter_places: Mapping[int, StarterPlace]
    # AreaTable id -> name, for a quest's ZoneOrSort.
    areas: Mapping[int, str]
