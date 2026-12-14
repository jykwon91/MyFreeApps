"""One ItemSparse row as a simulator item row. Pure functions over table rows."""
from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any

from scripts.wow_gear.loot import as_int
from scripts.wow_items.build import JUNK_NAME, class_list
from scripts.wow_items.client_ids import (
    ARMOR_SUBCLASS_SHIELD,
    BONUS_ARMOR_STAT_ID,
    CASTER_WEAPON_FLAG,
    ITEM_CLASS_ARMOR,
    ITEM_CLASS_WEAPON,
    SPELL_STAT_IDS,
    UNNAMED_SUBCLASSES,
)
from scripts.wow_items.formula import (
    BudgetTables,
    armor_value,
    damage_table,
    is_wand,
    round_half_up,
    stat_budget,
    stat_lines,
    stat_values,
    weapon_damage,
)
from scripts.wow_sim_items.shield_block import Cell, block_value
from scripts.wow_sim_items.wording import (
    INVENTORY_TYPE_NAMES,
    LINE_BY_STAT_ID,
    PRIMARY_BY_STAT_ID,
    RESISTANCE_BY_STAT_ID,
)

MAX_REQUIRED_LEVEL = 60
UNCOMMON = 2
THROWN = 25
COLUMNS = [
    "id", "name", "quality", "itemLevel", "requiredLevel", "inventoryType", "subclass", "classes",
    "armor", "weapon", "stats", "resistances", "effects", "set", "missing", "notes",
]


@dataclass(frozen=True)
class Context:
    budget: BudgetTables
    subclass_names: Mapping[tuple[int, int], str]
    observed_block: Mapping[Cell, int]
    era_block: Mapping[int, Mapping[str, str]]
    suffix_ids: frozenset[int]
    classic_ids: frozenset[int]


def subclass_of(sparse: Mapping[str, str], item: Mapping[str, str], names: Mapping[tuple[int, int], str]) -> str | None:
    """The word the engine's proficiency rules read: "Plate", "Sword", "Shield", "Idol"."""
    class_id = as_int(item["ClassID"])
    if class_id not in (ITEM_CLASS_ARMOR, ITEM_CLASS_WEAPON):
        return None
    name = names.get((class_id, as_int(item["SubclassID"])))
    return None if name in UNNAMED_SUBCLASSES else name


def is_candidate(sparse: Mapping[str, str]) -> bool:
    """Whether a level-60 character could wear it in a slot the engine has."""
    name = (sparse.get("Display_lang") or "").strip()
    return (
        bool(name)
        and not JUNK_NAME.search(name)
        and as_int(sparse["InventoryType"]) in INVENTORY_TYPE_NAMES
        and as_int(sparse.get("RequiredLevel")) <= MAX_REQUIRED_LEVEL
    )


def build_record(
    sparse: Mapping[str, str],
    item: Mapping[str, str],
    effects: list[list[str]],
    effect_notes: list[str],
    set_id: int,
    context: Context,
) -> list[Any]:
    """``COLUMNS`` order. ``missing`` lists why a sim must refuse the item (empty when it may use it); ``notes`` what to tell."""
    item_id = as_int(sparse["ID"])
    quality = as_int(sparse["OverallQualityID"])
    level = as_int(sparse["ItemLevel"])
    missing: list[str] = []
    notes = list(effect_notes)
    stats: dict[str, int] = {}
    resistances: dict[str, int] = {}
    lines: list[list[str]] = []

    values = stat_values(dict(sparse), context.budget)
    if values is None:
        missing.append("The client has no stat budget for this item, so its stat amounts are unknown.")
        values = {}
    for stat_id, amount in values.items():
        if stat_id in PRIMARY_BY_STAT_ID:
            stats[PRIMARY_BY_STAT_ID[stat_id]] = amount
        elif stat_id in RESISTANCE_BY_STAT_ID:
            resistances[RESISTANCE_BY_STAT_ID[stat_id]] = amount
        elif stat_id in LINE_BY_STAT_ID:
            lines.append(["Equip", LINE_BY_STAT_ID[stat_id].format(amount).replace("+-", "-")])
        else:
            missing.append(f"Client stat {stat_id} (+{amount}) has no engine stat.")

    armor = armor_value(dict(sparse), dict(item), context.budget)
    bonus_percent = sum(p for stat_id, p in stat_lines(dict(sparse)) if stat_id == BONUS_ARMOR_STAT_ID)
    modifier = as_int(sparse.get("QualityModifier"))
    if bonus_percent and modifier:
        armor = armor or modifier
    elif bonus_percent:
        # With no QualityModifier the total doesn't hold the bonus armor: the captured items with
        # this shape show exactly this much more than the armor tables give.
        budget = stat_budget(dict(sparse), context.budget)
        if budget is None:
            missing.append("The client has no stat budget for this item, so its bonus armor is unknown.")
        else:
            armor = (armor or 0) + round_half_up(budget * bonus_percent / 10000)

    is_shield = as_int(item["ClassID"]) == ITEM_CLASS_ARMOR and as_int(item["SubclassID"]) == ARMOR_SUBCLASS_SHIELD
    if is_shield:
        block, note = block_value(level, quality, context.observed_block, context.era_block)
        if block is None:
            missing.append("No block value is known for this shield.")
        elif block > 0:
            lines.insert(0, ["Stat", f"{block} Block"])
        if note:
            notes.append(note)

    weapon = None
    if damage_table(dict(sparse), dict(item)) is not None:
        damage = weapon_damage(dict(sparse), dict(item), context.budget)
        if damage is None:
            missing.append("The client files don't give this weapon's damage.")
        else:
            dps = round((damage.min_damage + damage.max_damage) / 2 / damage.speed, 2)
            weapon = [damage.min_damage, damage.max_damage, damage.speed, dps]
    spell_stats = any(s in SPELL_STAT_IDS for s, _ in stat_lines(dict(sparse)))
    if as_int(sparse.get("Flags_4")) & CASTER_WEAPON_FLAG and not spell_stats and not is_wand(dict(item)):
        missing.append("The game adds spell power to this weapon that the client files don't hold.")

    if item_id in context.suffix_ids:
        missing.append("Its stats come from a random suffix, which the item list doesn't hold.")
    elif (
        quality >= UNCOMMON and item_id not in context.classic_ids and not set_id
        and not (values or effects or bonus_percent)
    ):
        missing.append("A new Forever item with no stats or effects: probably a random suffix.")

    classes = class_list(dict(sparse))
    return [
        item_id,
        sparse["Display_lang"].strip(),
        quality,
        level,
        as_int(sparse.get("RequiredLevel")),
        INVENTORY_TYPE_NAMES[as_int(sparse["InventoryType"])],
        # The engine finds a thrown weapon by its inventory type, with no subclass, as captured.
        None if as_int(sparse["InventoryType"]) == THROWN else subclass_of(sparse, item, context.subclass_names),
        classes,
        armor,
        weapon,
        dict(sorted(stats.items())),
        dict(sorted(resistances.items())),
        lines + effects,
        set_id,
        missing,
        notes,
    ]
