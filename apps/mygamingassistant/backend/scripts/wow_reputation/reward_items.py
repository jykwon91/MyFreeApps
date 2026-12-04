"""Tooltips for reputation rewards the item list leaves out.

``items.json`` holds only uncommon-or-better gear with stats, and a recipe item that teaches a known
recipe has its own tooltip. Everything else a faction sells (consumables, signposts, tabards, quest
and utility items) gets a row here: what its Use / Equip / Chance on hit spells say, in the client's
own wording, and its flavor text. Pure functions over table rows.
"""
from __future__ import annotations

from collections.abc import Callable, Mapping
from typing import Any

from scripts.wow_food.tooltip import SpellBook, evaluate, format_duration, unresolved_tokens
from scripts.wow_gear.loot import as_int
from scripts.wow_items.client_ids import QUALITY_BY_ID, SLOT_BY_INVENTORY_TYPE

Row = Mapping[str, Any]

# ItemEffect.TriggerType -> the word the game's tooltip starts the line with. Other triggers (learning) have none.
TRIGGER_LABELS = {0: "Use", 1: "Equip", 2: "Chance on hit", 5: "Use"}
USE_LABEL = "Use"
# SpellEffect.Effect of the textless "learn this" spell on patterns and companions; the flavor text says what it teaches.
EFFECT_LEARN_SPELL = 36


def item_effect_rows(links: list[Row], effects: Mapping[int, Row]) -> dict[int, list[Row]]:
    """Item id -> its ``ItemEffect`` rows in tooltip order."""
    out: dict[int, list[Row]] = {}
    for link in links:
        effect = effects.get(as_int(link["ItemEffectID"]))
        if effect and as_int(effect["SpellID"]):
            out.setdefault(as_int(link["ItemID"]), []).append(effect)
    return {
        item: sorted(rows, key=lambda r: (as_int(r.get("LegacySlotIndex")), as_int(r["ID"])))
        for item, rows in out.items()
    }


def _only_learns(book: SpellBook, spell_id: int) -> bool:
    effects = book.effects.get(spell_id, [])
    return bool(effects) and all(e.effect == EFFECT_LEARN_SPELL for e in effects)


def effect_lines(rows: list[Row], book: SpellBook, cooldowns_ms: Mapping[int, int]) -> tuple[list[str], int]:
    """The tooltip lines of an item's effects, and how many have no text the files can fill in."""
    lines: list[str] = []
    hidden = 0
    for row in rows:
        label = TRIGGER_LABELS.get(as_int(row["TriggerType"]))
        if label is None:
            continue
        spell = as_int(row["SpellID"])
        text = evaluate(book, spell, conditional_else=True)
        if not text and _only_learns(book, spell):
            continue
        if not text or unresolved_tokens(text):
            hidden += 1
            continue
        cooldown = as_int(row.get("CoolDownMSec"))
        if cooldown <= 0:
            cooldown = cooldowns_ms.get(spell, 0) or as_int(row.get("CategoryCoolDownMSec"))
        wait = f" ({format_duration(cooldown)} cooldown)" if label == USE_LABEL and cooldown > 0 else ""
        lines.append(f"{label}: {text}{wait}")
    return lines, hidden


def other_items(
    rewards: list[list[Any]],
    columns: list[str],
    factions: Mapping[str, list[Any]],
    listed_ids: set[int],
    sparse: Mapping[int, Row],
    effects: Mapping[int, list[Row]],
    book: SpellBook,
    cooldowns_ms: Mapping[int, int],
    armor_of: Callable[[int], int],
    skill_names: Mapping[int, str],
) -> dict[str, dict[str, Any]]:
    """Item id -> its tooltip, for every Forever reward that has no gear row and teaches no known recipe."""
    at = {name: i for i, name in enumerate(columns)}
    out: dict[str, dict[str, Any]] = {}
    for reward in rewards:
        item_id = reward[at["id"]]
        if item_id in listed_ids or reward[at["teaches"]]:
            continue
        row = sparse[item_id]
        lines, hidden = effect_lines(effects.get(item_id, []), book, cooldowns_ms)
        out[str(item_id)] = {
            "name": reward[at["name"]],
            "quality": QUALITY_BY_ID[reward[at["quality"]]],
            "bind": as_int(row.get("Bonding")) or None,
            "slot": SLOT_BY_INVENTORY_TYPE.get(reward[at["inventoryType"]]),
            "armor": armor_of(item_id) or None,
            "requiredLevel": as_int(row.get("RequiredLevel")),
            "faction": factions[str(reward[at["faction"]])][0],
            "rank": reward[at["rank"]],
            "skill": [skill_names[reward[at["skillLine"]]], reward[at["skill"]] or 0] if reward[at["skillLine"]] else None,
            "buyPrice": reward[at["buy"]],
            "effects": lines,
            "hiddenEffects": hidden,
            "description": str(row.get("Description_lang") or "").strip() or None,
        }
    return out
