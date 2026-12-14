"""What applies each permanent enchant, and what it fits, from the client's spell tables.

An enchanting recipe, an armor kit or a libram is a spell with an "enchant item" effect naming the
``SpellItemEnchantment`` row; its ``SpellEquippedItems`` row says which items it can target. The fits
are worded as the item rows word an inventory type ("Wrist", "Two-Hand", "Shield"), so the engine maps
an enchant to its slots the way it maps an item.
"""
from __future__ import annotations

from collections import defaultdict
from collections.abc import Iterable, Mapping

from scripts.wow_gear.loot import as_int
from scripts.wow_sim_items.wording import INVENTORY_TYPE_NAMES

# SpellEffect.Effect: enchant an item permanently.
EFFECT_ENCHANT_ITEM = 53

ITEM_CLASS_WEAPON = 2
ITEM_CLASS_ARMOR = 4
ARMOR_SUBCLASS_SHIELD = 6
# A target inventory type the item rows word by subclass instead: 14 is a shield.
INVENTORY_TYPE_SHIELD = 14

# ItemSubclass (weapon) -> the inventory type every item of it has.
WEAPON_FIT_BY_SUBCLASS: dict[int, str] = {
    0: "One-Hand", 4: "One-Hand", 7: "One-Hand", 13: "One-Hand", 15: "One-Hand",
    1: "Two-Hand", 5: "Two-Hand", 6: "Two-Hand", 8: "Two-Hand", 10: "Two-Hand", 17: "Two-Hand",
    2: "Ranged", 3: "Ranged", 18: "Ranged", 19: "Ranged",
    16: "Thrown",
}


def _bits(mask: int) -> list[int]:
    return [bit for bit in range(32) if mask & (1 << bit)]


def spell_fits(equipped: Mapping[str, str]) -> list[str]:
    """The inventory types one ``SpellEquippedItems`` row lets the spell target."""
    item_class, subclasses, inventory_types = (
        as_int(equipped[column]) for column in ("EquippedItemClass", "EquippedItemSubclass", "EquippedItemInvTypes")
    )
    if item_class == ITEM_CLASS_WEAPON:
        fits = [WEAPON_FIT_BY_SUBCLASS[bit] for bit in _bits(subclasses) if bit in WEAPON_FIT_BY_SUBCLASS]
    elif item_class == ITEM_CLASS_ARMOR:
        fits = [
            "Shield" if bit == INVENTORY_TYPE_SHIELD else INVENTORY_TYPE_NAMES[bit]
            for bit in _bits(inventory_types)
            if bit == INVENTORY_TYPE_SHIELD or bit in INVENTORY_TYPE_NAMES
        ]
        if ARMOR_SUBCLASS_SHIELD in _bits(subclasses):
            fits.append("Shield")
    else:
        fits = []
    return sorted(set(fits))


def enchant_fits(
    spell_effects: Iterable[Mapping[str, str]], equipped_items: Iterable[Mapping[str, str]]
) -> dict[int, tuple[list[int], list[str]]]:
    """By enchant id: the spells that apply it, and every inventory type one of them can target."""
    spells: dict[int, set[int]] = defaultdict(set)
    for effect in spell_effects:
        if as_int(effect["Effect"]) == EFFECT_ENCHANT_ITEM:
            spells[as_int(effect["EffectMiscValue_0"])].add(as_int(effect["SpellID"]))
    fits_by_spell: dict[int, set[str]] = defaultdict(set)
    for row in equipped_items:
        fits_by_spell[as_int(row["SpellID"])].update(spell_fits(row))
    return {
        enchant: (sorted(ids), sorted({fit for spell in ids for fit in fits_by_spell.get(spell, set())}))
        for enchant, ids in spells.items()
    }
