"""Permanent enchants as simulator rows: the armory's name for each, and its effects in the engine's words.

The armory shows an enchant by its ``SpellItemEnchantment`` name ("Stamina +5 and Armor +40"), so that
name, with its ``$kN`` points filled in, is the key the simulator looks an enchant up by. Each effect is
worded the way the item rows word the same stat (``wording.py``), so the engine's item parser reads both.
An equip spell is worded from its auras when every aura is one the table below knows, else from its
tooltip or effects (``describe.py``), else kept as its name with a note: never trimmed to the part that could be read.
"""
from __future__ import annotations

import re
from collections.abc import Mapping
from typing import Any

from scripts.wow_food.tooltip import SpellBook
from scripts.wow_gear.loot import as_int
from scripts.wow_sim_items.describe import describe_spell
from scripts.wow_sim_items.wording import (
    AURA_STAT_NAMES,
    LINE_BY_STAT_ID,
    PRIMARY_BY_STAT_ID,
    RESISTANCE_BY_SCHOOL_INDEX,
    RESISTANCE_BY_STAT_ID,
    SCHOOL_BY_MASK,
)

ENCHANT_COLUMNS = ["id", "name", "effects", "missing", "notes", "spells", "fits"]

# SpellItemEnchantment.Effect_N.
EFFECT_PROC = 1
EFFECT_DAMAGE = 2
EFFECT_EQUIP_SPELL = 3
EFFECT_RESISTANCE = 4
EFFECT_STAT = 5
EFFECT_USE_SPELL = 7

# SpellEffect.Effect for "apply aura", and the auras an enchant's equip spell is worded from.
APPLY_AURA = 6
AURA_MOD_DAMAGE_DONE = 13
AURA_MOD_RESISTANCE = 22
AURA_MOD_STAT = 29
AURA_MOD_INCREASE_SPEED = 31
AURA_MOD_INCREASE_MOUNTED_SPEED = 32
AURA_MOD_MOUNTED_SPEED_ALWAYS = 130
AURA_MOD_HEALING_DONE = 135
ALL_STATS = -1
SPELL_KINDS = {EFFECT_EQUIP_SPELL: "Equip", EFFECT_PROC: "Chance on hit", EFFECT_USE_SPELL: "Use"}
ARMOR_MASK = 1
ALL_MAGIC_MASK = 126

_POINT_TOKEN = re.compile(r"\$k([1-3])")


def enchant_name(row: Mapping[str, str]) -> str:
    """The name as the armory shows it: ``$k1`` is effect 1's points."""
    points = [as_int(row[f"EffectPointsMin_{i}"]) for i in range(3)]
    return _POINT_TOKEN.sub(lambda m: str(points[int(m.group(1)) - 1]), row["Name_lang"])


def _aura_lines(effect: int, aura: int, amount: int, misc: int) -> list[str] | None:
    """One aura as engine lines; None for one this table doesn't know."""
    if effect != APPLY_AURA:
        return None
    if aura == AURA_MOD_STAT:
        names = list(AURA_STAT_NAMES.values()) if misc == ALL_STATS else [AURA_STAT_NAMES.get(misc)]
        return None if None in names else [f"+{amount} {name}" for name in names]
    if aura == AURA_MOD_HEALING_DONE:
        return [f"+{amount} Healing"]
    if aura == AURA_MOD_DAMAGE_DONE:
        if misc == ALL_MAGIC_MASK:
            return [f"+{amount} Spell Damage"]
        return [f"+{amount} {SCHOOL_BY_MASK[misc]} Spell Damage"] if misc in SCHOOL_BY_MASK else None
    if aura == AURA_MOD_RESISTANCE:
        if misc == ARMOR_MASK:
            return [f"+{amount} Armor"]
        if misc == ALL_MAGIC_MASK:
            return [f"+{amount} All Resistances"]
        return [f"+{amount} {SCHOOL_BY_MASK[misc]} Resistance"] if misc in SCHOOL_BY_MASK else None
    if aura == AURA_MOD_INCREASE_SPEED:
        return [f"Increases movement speed by {amount}%."]
    if aura in (AURA_MOD_INCREASE_MOUNTED_SPEED, AURA_MOD_MOUNTED_SPEED_ALWAYS):
        return [f"Increases mounted movement speed by {amount}%."]
    return None


def _spell_lines(spell: int, book: SpellBook) -> tuple[list[str], str | None]:
    """An equip spell's lines, and a note when only its name could be kept."""
    effects = book.effects.get(spell, [])
    worded = [_aura_lines(e.effect, e.aura, round(e.base_points), e.misc) for e in effects]
    if effects and all(lines is not None for lines in worded):
        return [line for lines in worded for line in lines or []], None
    text = describe_spell(book, spell)
    if text:
        return [text], None
    raw = book.descriptions.get(spell) or f"spell {spell}: {book.names.get(spell, 'unnamed')}"
    return [raw], f"The client files can't word spell {spell}."


def _stat_line(stat_id: int, amount: int) -> str | None:
    if stat_id in PRIMARY_BY_STAT_ID:
        return f"+{amount} {PRIMARY_BY_STAT_ID[stat_id].capitalize()}"
    if stat_id in RESISTANCE_BY_STAT_ID:
        return f"+{amount} {RESISTANCE_BY_STAT_ID[stat_id].capitalize()} Resistance"
    template = LINE_BY_STAT_ID.get(stat_id)
    return template.format(amount) if template else None


def enchant_record(row: Mapping[str, str], book: SpellBook) -> list[Any]:
    """``[id, name, [[kind, text], ...], missing, notes]`` for one SpellItemEnchantment row.

    ``missing`` refuses the enchant (an input the engine has no stat for); ``notes`` explains a line kept
    in the client's raw words, which the engine then lists as not modelled.
    """
    effects: list[list[str]] = []
    missing: list[str] = []
    notes: list[str] = []
    for i in range(3):
        kind, arg, points = (as_int(row[f"{column}_{i}"]) for column in ("Effect", "EffectArg", "EffectPointsMin"))
        if kind == 0:
            continue
        if kind == EFFECT_STAT:
            line = _stat_line(arg, points)
            if line is None:
                missing.append(f"Client stat {arg} has no engine stat.")
            else:
                effects.append(["Equip", line])
        elif kind == EFFECT_RESISTANCE:
            if arg in RESISTANCE_BY_SCHOOL_INDEX:
                effects.append(["Equip", f"+{points} {RESISTANCE_BY_SCHOOL_INDEX[arg]}"])
            else:
                missing.append(f"Resistance school {arg} isn't known to the simulator.")
        elif kind == EFFECT_DAMAGE:
            effects.append(["Equip", f"+{points} Weapon Damage"])
        elif kind in SPELL_KINDS:
            lines, note = _spell_lines(arg, book)
            effects.extend([SPELL_KINDS[kind], line] for line in lines)
            if note:
                notes.append(note)
        else:
            missing.append(f"Enchant effect type {kind} isn't known to the simulator.")
    if not effects and not missing:
        missing.append("The client row has no effect.")
    return [as_int(row["ID"]), enchant_name(row), effects, missing, notes]


def enchant_records(
    rows: list[Mapping[str, str]], book: SpellBook, fits: Mapping[int, tuple[list[int], list[str]]]
) -> list[list[Any]]:
    """Every permanent enchant whose name the armory can show, by id, with what applies it and what it fits.

    A timed one (an oil, a poison) is the preset's consumable, not something a profile reads off its
    gear. A name still holding a token is one the armory would show filled in, which this can't do.
    ``fits`` is ``enchant_fits``; an enchant no spell applies fits nothing.
    """
    records = [
        [*enchant_record(row, book), *map(list, fits.get(as_int(row["ID"]), ([], [])))]
        for row in rows
        if as_int(row["Duration"]) == 0 and "$" not in enchant_name(row)
    ]
    return sorted(records, key=lambda record: record[0])
