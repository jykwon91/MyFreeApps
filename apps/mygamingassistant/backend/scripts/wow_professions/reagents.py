"""A recipe spell's reagents from the client's ``SpellReagents`` rows: ``Reagent_N`` / ``ReagentCount_N``, slot order kept.

A slot can name an item with count 0: Forever's hotfixes take a reagent off a recipe
that way (Pearly Leggings' Greater Astral Essence, 3 in the client file, 0 hotfixed),
and the client file has such slots too. A count of 0 asks for none of the item, so it
is not a reagent of the recipe.
"""
from __future__ import annotations

from collections.abc import Iterable, Mapping

from scripts.wow_item_pages.loot_chances import as_int

REAGENT_SLOTS = 8

Pairs = list[tuple[int, int]]


def spell_reagent_slots(rows: Iterable[Mapping[str, str]]) -> dict[int, Pairs]:
    """Recipe spell -> [(item, count)] for every slot that names an item, count 0 included: the table as it is.

    Stops on a spell with two rows: which one the game uses isn't known.
    """
    out: dict[int, Pairs] = {}
    for r in rows:
        if as_int(r["SpellID"]) in out:
            raise ValueError(f"SpellReagents has two rows for spell {r['SpellID']}")
        pairs = [(as_int(r[f"Reagent_{i}"]), as_int(r[f"ReagentCount_{i}"])) for i in range(REAGENT_SLOTS)]
        out[as_int(r["SpellID"])] = [(item, count) for item, count in pairs if item > 0]
    return out


def needed(slots: Pairs) -> Pairs:
    """The slots a crafter must bring: count above 0."""
    return [(item, count) for item, count in slots if count > 0]


def spell_reagents(rows: Iterable[Mapping[str, str]]) -> dict[int, Pairs]:
    """Recipe spell -> the reagents a craft takes, [(item, count)] in slot order."""
    return {spell: needed(slots) for spell, slots in spell_reagent_slots(rows).items()}
