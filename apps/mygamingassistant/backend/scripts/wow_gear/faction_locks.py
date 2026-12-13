"""Which gear only one side can get, and the cmangos conditions that say who may buy it."""
from __future__ import annotations

import re
from collections import defaultdict
from collections.abc import Iterable, Mapping
from typing import Any

from scripts.wow_gear.loot import as_int
from scripts.wow_items.forever_items import BIND_ON_PICKUP
from scripts.wow_reputation.rewards import ITEM_COLUMNS, race_side
from scripts.wow_world_map.factions import ALLIANCE, HORDE, FactionTemplate, usable_by

Row = Mapping[str, Any]

# Forever's own PvP vendor gear ("Premier Warlord's Felweave Hood", "Premier
# Field Marshal's Dreadweave Coronal") has no PvP rank requirement in the
# client, so the name marks it. Checked on build 1.60.1: every "Premier" item
# that is in a set (359 of 537) is in one of the client's PvP rank sets
# (Champion's / Lieutenant Commander's / Warlord's / Field Marshal's ...).
FOREVER_PVP_PREFIX = "Premier "
# The faction-specific PvP rank titles, as they lead an item's name.
ALLIANCE_RANK_NAME = re.compile(
    r"^(?:Premier )?(?:Private|Corporal|Master Sergeant|Sergeant Major|Knight|Lieutenant Commander|Commander"
    r"|Marshal|Field Marshal|Grand Marshal)\b"
)
HORDE_RANK_NAME = re.compile(
    r"^(?:Premier )?(?:Scout|Grunt|Senior Sergeant|First Sergeant|Stone Guard|Blood Guard|Legionnaire|Centurion"
    r"|Champion|Lieutenant General|General|Warlord|High Warlord)\b"
)
# cmangos ``conditions.type``: 5 = a minimum reputation rank (value1 = faction),
# -1 / -2 = all / any of the conditions in value1..value4.
CONDITION_REPUTATION_RANK_MIN = 5
CONDITION_GROUPS = frozenset({-1, -2})
MAX_CONDITION_DEPTH = 4

def rank_side(name: str) -> str | None:
    """``alliance`` / ``horde`` for a name led by one side's PvP rank ("Premier High Warlord's Blade").

    "Sergeant" is a rank on both sides, so it names neither.
    """
    if ALLIANCE_RANK_NAME.match(name):
        return "alliance"
    return "horde" if HORDE_RANK_NAME.match(name) else None


def item_sides(sparse_rows: Iterable[Row], reward_rows: Iterable[list[Any]], gear_ids: set[int]) -> dict[int, str]:
    """Item id -> the only side that can use it: its race mask, reputation reward or PvP rank."""
    id_at, side_at = ITEM_COLUMNS.index("id"), ITEM_COLUMNS.index("side")
    sides = {row[id_at]: row[side_at] for row in reward_rows if row[side_at] and row[id_at] in gear_ids}
    for row in sparse_rows:
        item_id, side = as_int(row["ID"]), race_side(as_int(row.get("AllowableRace_0")))
        name = str(row.get("Display_lang") or "")
        if side is None and (as_int(row.get("RequiredPVPRank")) > 0 or name.startswith(FOREVER_PVP_PREFIX)):
            side = rank_side(name)
        if side and item_id in gear_ids:
            sides[item_id] = side
    return sides


def vendor_sides(
    item_rows: Iterable[Row],
    creature_rows: Iterable[Row],
    vendor_rows: Iterable[Row],
    vendor_template_rows: Iterable[Row],
    templates: Mapping[int, FactionTemplate],
    gear_ids: set[int],
    other_sources: set[int],
    conditions: Mapping[int, Row],
    reputation_sides: Mapping[int, str],
) -> dict[int, str]:
    """Item id -> ``A`` / ``H`` for bind-on-pickup gear only one side can buy (battleground rewards).

    A sale that asks for a side's reputation (``reputation_sides``) is that side's, whoever sells it;
    else it is the side the vendor may be used by.

    ``other_sources``: items also had from a quest, loot or a craft, which no vendor's side locks.
    """
    creatures = {as_int(r["Entry"]): r for r in creature_rows}
    by_template: dict[int, list[int]] = defaultdict(list)
    for entry, creature in creatures.items():
        if as_int(creature["VendorTemplateId"]):
            by_template[as_int(creature["VendorTemplateId"])].append(entry)
    sales: dict[int, set[tuple[int, int]]] = defaultdict(set)  # item -> (vendor, condition)
    for row in vendor_rows:
        sales[as_int(row["item"])].add((as_int(row["entry"]), as_int(row.get("condition_id"))))
    for row in vendor_template_rows:
        for entry in by_template.get(as_int(row["entry"]), ()):
            sales[as_int(row["item"])].add((entry, as_int(row.get("condition_id"))))

    def buyer(vendor: int, condition: int) -> str | None:
        asked = {reputation_sides[f] for f in condition_factions(conditions, condition) if f in reputation_sides}
        if len(asked) == 1:
            return asked.pop()
        return usable_by(as_int(creatures[vendor]["Faction"]), dict(templates))

    bound = {as_int(r["entry"]) for r in item_rows if as_int(r["bonding"]) == BIND_ON_PICKUP}
    out: dict[int, str] = {}
    for item_id in sorted((bound & gear_ids) - other_sources):
        sides = {buyer(vendor, condition) for vendor, condition in sales.get(item_id, ()) if vendor in creatures}
        if sides in ({ALLIANCE}, {HORDE}):
            out[item_id] = sides.pop()
    return out


def condition_factions(conditions: Mapping[int, Row], entry: int, depth: int = 0) -> set[int]:
    """Factions a cmangos ``conditions`` entry asks a reputation rank of (following AND / OR groups)."""
    row = conditions.get(entry)
    if row is None or depth > MAX_CONDITION_DEPTH:
        return set()
    kind = as_int(row["type"])
    if kind == CONDITION_REPUTATION_RANK_MIN:
        return {as_int(row["value1"])}
    if kind in CONDITION_GROUPS:
        return set().union(*(condition_factions(conditions, as_int(row[f"value{n}"]), depth + 1) for n in range(1, 5)))
    return set()
