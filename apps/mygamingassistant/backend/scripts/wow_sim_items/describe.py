"""A spell's effect line in words, for a spell whose description the client leaves empty.

Most item and enchant spells carry a tooltip; the ones that don't still say what they do in their aura
text ("In a Forest or Grassland area, Attack Power increased by an additional 28.") or in their effects
alone. This words those two shapes the way the game words the same effect elsewhere, so the simulator
reads them as it reads any other line. A spell none of these can word is left to the caller, which keeps
its name and notes it.
"""
from __future__ import annotations

from collections.abc import Mapping
from dataclasses import replace

from scripts.wow_food.tooltip import AuraOptions, SpellBook, evaluate, format_duration, roll_range, unresolved_tokens
from scripts.wow_gear.loot import as_int

APPLY_AURA = 6
AURA_PROC_TRIGGER_SPELL = 42
# Classic's shield spikes: "Deals 20 to 30 Physical damage every time you block." cmangos classic-db's
# spell_proc_event gives the Thorium Shield Spike aura (16624) procEx 64, PROC_EX_BLOCK, and Crest of
# Retribution's line, the same aura on an item, says it in words.
AURA_PROC_TRIGGER_DAMAGE = 43
PHYSICAL_SCHOOL = 1
# SpellAuraOptions.ProcTypeMask: dealing a helpful (0x4000) or a harmful (0x10000) spell.
DEAL_SPELL_MASK = 0x4000 | 0x10000
FULL_CHANCE = 100


def _worded(text: str) -> str | None:
    return text if text and not unresolved_tokens(text) else None


def _cast_proc(book: SpellBook, spell: int) -> str | None:
    """A proc on your own spells that casts another spell: "Your spellcasts have a 35% chance to ..."."""
    effects = book.effects.get(spell, [])
    options = book.aura_options.get(spell)
    if len(effects) != 1 or options is None:
        return None
    effect = effects[0]
    if (effect.effect, effect.aura) != (APPLY_AURA, AURA_PROC_TRIGGER_SPELL) or not effect.trigger:
        return None
    if options.proc_type_mask & ~DEAL_SPELL_MASK or not options.proc_type_mask & DEAL_SPELL_MASK:
        return None
    if not 0 < options.proc_chance < FULL_CHANCE:
        return None
    what = _worded(evaluate(book, effect.trigger, conditional_else=True))
    if what is None:
        return None
    # "Increases your Spirit by 100%." -> "increase your Spirit by 100%", to follow "a 35% chance to".
    verb, _, rest = what.rstrip(".").partition(" ")
    verb = verb.lower()
    what = f"{verb[:-1] if verb.endswith('s') else verb} {rest}"
    duration = book.durations_ms.get(effect.trigger, 0)
    lasting = f" for {format_duration(duration)}" if duration > 0 else ""
    cooldown = (
        f" Can only occur once every {format_duration(options.proc_cooldown_ms)}."
        if options.proc_cooldown_ms > 0 else ""
    )
    return f"Your spellcasts have a {options.proc_chance}% chance to {what}{lasting}.{cooldown}"


def _block_damage(book: SpellBook, spell: int) -> str | None:
    """A shield spike's physical damage on each block."""
    effects = book.effects.get(spell, [])
    if len(effects) != 1:
        return None
    effect = effects[0]
    if (effect.effect, effect.aura, effect.misc) != (APPLY_AURA, AURA_PROC_TRIGGER_DAMAGE, 0) or effect.base_points <= 0:
        return None
    return f"Deals {roll_range(effect)} Physical damage every time you block."


def describe_spell(book: SpellBook, spell: int) -> str | None:
    """The spell's line: its tooltip, else its aura text, else one built from its effects; None if none."""
    if book.descriptions.get(spell):
        return _worded(evaluate(book, spell, conditional_else=True))
    aura_text = book.aura_descriptions.get(spell)
    if aura_text:
        worded = _worded(evaluate(book, spell, aura_text, conditional_else=True))
        if worded:
            return worded
    return _cast_proc(book, spell) or _block_damage(book, spell)


def fill_aura_options(book: SpellBook, rows: list[Mapping[str, str]]) -> None:
    """``SpellAuraOptions`` into the book: what ``$h`` and ``$proccooldown`` read, and what a proc triggers on."""
    for row in rows:
        if as_int(row.get("DifficultyID")) != 0:
            continue
        book.aura_options.setdefault(
            as_int(row["SpellID"]),
            AuraOptions(
                proc_chance=as_int(row.get("ProcChance")),
                proc_charges=as_int(row.get("ProcCharges")),
                stacks=as_int(row.get("CumulativeAura")),
                proc_cooldown_ms=as_int(row.get("ProcCategoryRecovery")),
                proc_type_mask=as_int(row.get("ProcTypeMask_0")),
            ),
        )


def fill_radii(book: SpellBook, effect_rows: list[Mapping[str, str]], radius_rows: list[Mapping[str, str]]) -> None:
    """Each effect's radius (``SpellRadius``), what ``$a`` reads: "party members within 30 yards"."""
    yards = {as_int(row["ID"]): float(row.get("Radius") or 0) for row in radius_rows}
    radius_of = {
        (as_int(row["SpellID"]), as_int(row["EffectIndex"])): yards.get(as_int(row.get("EffectRadiusIndex_0")), 0.0)
        for row in effect_rows
        if as_int(row.get("DifficultyID")) == 0
    }
    book.effects = {
        spell: [replace(effect, radius_yards=radius_of.get((spell, effect.index), 0.0)) for effect in effects]
        for spell, effects in book.effects.items()
    }
