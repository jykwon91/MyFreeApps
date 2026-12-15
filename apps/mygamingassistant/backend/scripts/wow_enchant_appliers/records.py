"""One record per (item, enchant) that fits armor and isn't an Enchanting recipe. Pure over table rows."""
from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

from scripts.wow_enchant_appliers import sources
from scripts.wow_enchant_appliers.effects import enchant_stats
from scripts.wow_gear.loot import as_int

ARMOR_SLOTS = ("Head", "Shoulder", "Chest", "Hands", "Legs", "Feet")
LEATHERWORKING = 165
# ItemEffect.TriggerType 6: a Formula or Pattern teaching the spell, not an item that casts it.
TRIGGER_LEARN = 6
CLASS_BY_ID = {
    1: "warrior", 2: "paladin", 3: "hunter", 4: "rogue", 5: "priest",
    7: "shaman", 8: "mage", 9: "warlock", 11: "druid",
}

NOT_IN_CLIENT = "The item that applies it isn't in the Forever client (ItemSparse has no row)."
NO_SOURCE = "No Leatherworking recipe makes it, and it is none of the quest or quartermaster sources read here."
TURN_IN_NOT_IN_CLIENT = "A turn-in item of its quest isn't in the Forever client."


@dataclass(frozen=True)
class Data:
    #: clientEnchants.json rows by column name.
    enchants: list[dict[str, Any]]
    item_level_min: Mapping[int, int]
    sparse: Mapping[int, Mapping[str, str]]
    item_effects: Mapping[int, list[Mapping[str, str]]]
    enchanting_spells: frozenset[int]
    #: Item id -> the Leatherworking recipe spell that creates it.
    kit_recipes: Mapping[int, int]
    #: cmangos tables.
    dump: Mapping[str, list[Mapping[str, Any]]]


class _Classic:
    """The dump, indexed."""

    def __init__(self, dump: Mapping[str, list[Mapping[str, Any]]]) -> None:
        self.items = {int(r["entry"]): r for r in dump["item_template"]}
        self.quests = {int(r["entry"]): r for r in dump["quest_template"]}
        creatures = {int(r["Entry"]): r for r in dump["creature_template"]}
        self.givers: dict[int, list[str]] = {}
        for r in dump["creature_questrelation"]:
            self.givers.setdefault(int(r["quest"]), []).append(creatures[int(r["id"])]["Name"])
        templates: dict[int, list[int]] = {}
        for r in dump["npc_vendor_template"]:
            templates.setdefault(int(r["entry"]), []).append(int(r["item"]))
        self.vendors: dict[int, set[str]] = {}
        for r in dump["npc_vendor"]:
            self.vendors.setdefault(int(r["item"]), set()).add(creatures[int(r["entry"])]["Name"])
        for creature in creatures.values():
            for item in templates.get(as_int(creature.get("VendorTemplateId")), []):
                self.vendors.setdefault(item, set()).add(creature["Name"])

    def rewarding(self, quest_id: int) -> set[int]:
        quest = self.quests.get(quest_id, {})
        columns = [f"RewItemId{n}" for n in range(1, 5)] + [f"RewChoiceItemId{n}" for n in range(1, 7)]
        return {int(quest[c]) for c in columns if quest.get(c)}

    def turn_in(self, quest_id: int) -> list[tuple[int, int]]:
        quest = self.quests[quest_id]
        return [(int(quest[f"ReqItemId{n}"]), int(quest[f"ReqItemCount{n}"])) for n in range(1, 5) if quest.get(f"ReqItemId{n}")]


def _classes(mask: int) -> list[str] | None:
    """The classes an item is limited to; None = any class."""
    allowed = [name for class_id, name in CLASS_BY_ID.items() if mask < 0 or mask & (1 << (class_id - 1))]
    return None if len(allowed) == len(CLASS_BY_ID) else allowed


def _materials(turn_in: list[tuple[int, int]], data: Data) -> list[dict[str, Any]] | None:
    if any(item not in data.sparse for item, _ in turn_in):
        return None
    return [{"id": item, "name": data.sparse[item]["Display_lang"], "count": count} for item, count in turn_in]


def _from_quest(item_id: int, data: Data, classic: _Classic) -> dict[str, Any] | str | None:
    """How a quest hands the item out; a reason it can't be told; None when no listed quest does."""
    for source in sources.QUEST_SOURCES:
        for quest_id in source.quests:
            if item_id not in classic.rewarding(quest_id):
                continue
            quest = classic.quests[quest_id]
            materials = _materials(classic.turn_in(quest_id), data)
            if materials is None:
                return TURN_IN_NOT_IN_CLIENT
            faction = as_int(quest["RequiredMinRepFaction"])
            standing = None
            if faction:
                standing = {
                    "faction": sources.FACTION_NAMES[faction],
                    "rank": sources.STANDING_BY_REPUTATION[as_int(quest["RequiredMinRepValue"])],
                }
            cited = [source.forever_citation] if source.forever_citation else []
            return {
                "kind": source.kind,
                "level": as_int(quest["MinLevel"]),
                "how": {"type": "quest", "npcs": sorted(classic.givers[quest_id]), "area": source.area, "standing": standing},
                "materials": materials,
                # A negative reward is what the quest charges.
                "goldCopper": -as_int(quest["RewOrReqMoney"]) if as_int(quest["RewOrReqMoney"]) < 0 else None,
                "confirmed": source.forever_citation is not None,
                "source": "; ".join([f"cmangos classic-db quest {quest_id}", *cited]),
            }
    return None


def _from_vendor(item_id: int, data: Data, classic: _Classic) -> dict[str, Any] | None:
    item = classic.items.get(item_id)
    npcs = sorted(classic.vendors.get(item_id, ()))
    if not item or not npcs or as_int(item["RequiredReputationFaction"]) != sources.VENDOR_FACTION:
        return None
    return {
        "kind": sources.VENDOR_KIND,
        "level": 0,
        "how": {
            "type": "vendor",
            "npcs": npcs,
            "area": sources.VENDOR_AREA,
            "standing": {
                "faction": sources.FACTION_NAMES[sources.VENDOR_FACTION],
                "rank": sources.STANDING_BY_RANK[as_int(item["RequiredReputationRank"])],
            },
        },
        "materials": [],
        "goldCopper": as_int(item["BuyPrice"]),
        "confirmed": False,
        "source": f"cmangos classic-db vendor list and item_template {item_id}",
    }


def _applier_items(spell: int, data: Data) -> list[int]:
    return sorted(
        item
        for item, rows in data.item_effects.items()
        if any(as_int(r["SpellID"]) == spell and as_int(r["TriggerType"]) != TRIGGER_LEARN for r in rows)
    )


def build_appliers(data: Data) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    classic = _Classic(data.dump)
    appliers: list[dict[str, Any]] = []
    excluded: list[dict[str, Any]] = []
    for enchant in data.enchants:
        slots = [slot for slot in ARMOR_SLOTS if slot in enchant["fits"]]
        if not slots:
            continue
        for spell in enchant["spells"]:
            if spell in data.enchanting_spells:
                continue
            for item_id in _applier_items(spell, data):
                left_out = {"enchantId": enchant["id"], "itemId": item_id, "enchant": enchant["name"]}
                sparse = data.sparse.get(item_id)
                if sparse is None:
                    excluded.append({**left_out, "reason": NOT_IN_CLIENT})
                    continue
                recipe = data.kit_recipes.get(item_id)
                got = None
                if recipe is None:
                    got = _from_quest(item_id, data, classic) or _from_vendor(item_id, data, classic)
                    if got is None or isinstance(got, str):
                        excluded.append({**left_out, "name": sparse["Display_lang"], "reason": got or NO_SOURCE})
                        continue
                effect, stats, armor = enchant_stats(enchant["name"], [line for _, line in enchant["effects"]])
                if got is None:
                    got = {
                        "kind": "kit", "level": 0, "how": None, "materials": [], "goldCopper": None,
                        "confirmed": True, "source": f"Forever client; leatherworking.json recipe {recipe}",
                    }
                appliers.append({
                    "enchantId": enchant["id"],
                    "spell": spell,
                    "itemId": item_id,
                    "name": sparse["Display_lang"],
                    "slots": slots,
                    "effect": effect,
                    "stats": stats,
                    "armor": armor,
                    "itemLevelMin": data.item_level_min.get(enchant["id"], 0),
                    "classes": _classes(as_int(sparse["AllowableClass"])),
                    "craft": None if recipe is None else {"professionId": LEATHERWORKING, "spell": recipe},
                    **got,
                    "level": max(got["level"], as_int(sparse["RequiredLevel"])),
                })
    return appliers, excluded
