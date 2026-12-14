"""An item's Use / Equip / Chance on hit lines, in the client's own words."""
from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from scripts.wow_food.tooltip import SpellBook, evaluate, format_duration, unresolved_tokens
from scripts.wow_gear.loot import as_int
from scripts.wow_reputation.reward_items import TRIGGER_LABELS, USE_LABEL, _only_learns


def item_effects(
    rows: list[Mapping[str, Any]], book: SpellBook, cooldowns_ms: Mapping[int, int]
) -> tuple[list[list[str]], list[str]]:
    """``([kind, text], notes)`` for one item's ``ItemEffect`` rows.

    A spell the client files can't put into words is still listed, with its template or its name, and
    noted, so the engine reports it as an effect it doesn't model instead of losing it.
    """
    effects: list[list[str]] = []
    notes: list[str] = []
    for row in rows:
        kind = TRIGGER_LABELS.get(as_int(row["TriggerType"]))
        if kind is None:
            continue
        spell = as_int(row["SpellID"])
        text = evaluate(book, spell, conditional_else=True)
        if not text and _only_learns(book, spell):
            continue
        if not text or unresolved_tokens(text):
            raw = book.descriptions.get(spell) or f"spell {spell}: {book.names.get(spell, 'unnamed')}"
            effects.append([kind, raw])
            notes.append(f"The client files can't word the {kind} effect of spell {spell}.")
            continue
        cooldown = as_int(row.get("CoolDownMSec"))
        if cooldown <= 0:
            cooldown = cooldowns_ms.get(spell, 0) or as_int(row.get("CategoryCoolDownMSec"))
        wait = f" ({format_duration(cooldown)} cooldown)" if kind == USE_LABEL and cooldown > 0 else ""
        effects.append([kind, f"{text}{wait}"])
    return effects, notes


def set_bonuses(
    set_spells: list[Mapping[str, Any]], book: SpellBook
) -> tuple[dict[int, list[list[Any]]], dict[int, list[str]]]:
    """``(set id -> [pieces, text], set id -> notes)`` from ``ItemSetSpell``."""
    bonuses: dict[int, list[list[Any]]] = {}
    notes: dict[int, list[str]] = {}
    for row in sorted(set_spells, key=lambda r: (as_int(r["Threshold"]), as_int(r["SpellID"]))):
        set_id, spell = as_int(row["ItemSetID"]), as_int(row["SpellID"])
        text = evaluate(book, spell, conditional_else=True)
        if not text or unresolved_tokens(text):
            text = book.descriptions.get(spell) or f"spell {spell}: {book.names.get(spell, 'unnamed')}"
            notes.setdefault(set_id, []).append(f"The client files can't word the set bonus of spell {spell}.")
        bonuses.setdefault(set_id, []).append([as_int(row["Threshold"]), text])
    return bonuses, notes
