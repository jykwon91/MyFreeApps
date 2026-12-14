"""How the simulator's item parser words each client stat and slot.

The engine reads stats from tooltip text (``sim/vendor/.../itemData.ts``), in the wording of the
captured items it ships with, so a client stat is written as that sentence. Units are the client's
own: ``+N Defense Rating`` is N of stat 12 (the engine's table: 1 rating = 1 defense skill),
``+N Expertise Rating`` N of stat 37 (10 rating = 1%).
"""
from __future__ import annotations

# ItemSparse stat id -> the item file's primary stat field.
PRIMARY_BY_STAT_ID: dict[int, str] = {3: "agility", 4: "strength", 5: "intellect", 6: "spirit", 7: "stamina"}

# ItemSparse stat id -> resistance school.
RESISTANCE_BY_STAT_ID: dict[int, str] = {51: "fire", 52: "frost", 54: "shadow", 55: "nature", 56: "arcane"}

# ItemSparse stat id -> the engine's sentence for it. A stat id in none of the three maps has nowhere
# to go in the engine (health 1, mana 0, anything new): the item is refused, never trimmed.
LINE_BY_STAT_ID: dict[int, str] = {
    12: "+{} Defense Rating",
    13: "+{} Dodge Rating",
    14: "+{} Parry Rating",
    15: "+{} Block Rating",
    31: "+{} Hit Rating",
    32: "+{} Critical Strike Rating",
    36: "+{} Haste Rating",
    37: "+{} Expertise Rating",
    38: "+{} Attack Power",
    39: "+{} Ranged Attack Power",
    41: "+{} Healing",
    42: "+{} Spell Damage",
    43: "+{} Mana Regeneration",
    45: "+{} Spell Power",
    46: "+{} Health Regeneration",
    47: "+{} Spell Penetration",
    48: "+{} Block Value",
    84: "+{} Holy Spell Damage",
    85: "+{} Fire Spell Damage",
    86: "+{} Nature Spell Damage",
    87: "+{} Frost Spell Damage",
    88: "+{} Shadow Spell Damage",
    89: "+{} Arcane Spell Damage",
    # The rest are worded as the captured items word the same stat on the same item.
    83: "+{} Weapon Damage",
    91: "+{} Two-Handed Maces Skill",
    93: "+{} Axes Skill",
    94: "+{} Bows Skill",
    96: "+{} Daggers Skill",
    101: "+{} Polearms Skill",
    112: "+{} Herbalism Skill",
    114: "+{} Skinning Skill",
    117: "+{} Fishing",
    124: "+{} Spell Resistance",
    125: "+{} Attack Power Vs Humanoids",
    126: "+{} Attack Power Vs Elementals",
    127: "+{} Attack Power Vs Demons",
    128: "+{} Attack Power Vs Undead",
    129: "+{} Attack Power Vs Dragonkin",
    131: "+{} Attack Power Vs Beasts",
    133: "+{} Spell Damage Vs Humanoids",
    134: "+{} Spell Damage Vs Elementals",
    135: "+{} Spell Damage Vs Demons",
    136: "+{} Spell Damage Vs Undead",
    137: "+{} Spell Damage Vs Dragonkin",
    139: "+{} Spell Damage Vs Beasts",
}

# ItemSparse.InventoryType -> the item file's inventory type. Shirts (4), tabards (19), bags and
# ammunition have no slot in the engine.
INVENTORY_TYPE_NAMES: dict[int, str] = {
    1: "Head", 2: "Neck", 3: "Shoulder", 5: "Chest", 6: "Waist", 7: "Legs", 8: "Feet", 9: "Wrist",
    10: "Hands", 11: "Finger", 12: "Trinket", 13: "One-Hand", 14: "Off Hand", 15: "Ranged", 16: "Back",
    17: "Two-Hand", 20: "Chest", 21: "Main Hand", 22: "Off Hand", 23: "Held In Off-hand", 25: "Thrown",
    26: "Ranged", 28: "Relic",
}

# SpellItemEnchantment resistance effect argument -> what it adds (0 is armor, then the schools).
RESISTANCE_BY_SCHOOL_INDEX: dict[int, str] = {
    0: "Armor", 1: "Holy Resistance", 2: "Fire Resistance", 3: "Nature Resistance", 4: "Frost Resistance",
    5: "Shadow Resistance", 6: "Arcane Resistance",
}

# A one-school spell school mask -> its name, as the item lines word school spell damage and resistance.
SCHOOL_BY_MASK: dict[int, str] = {2: "Holy", 4: "Fire", 8: "Nature", 16: "Frost", 32: "Shadow", 64: "Arcane"}

# SPELL_AURA_MOD_STAT's stat (EffectMiscValue) -> the engine's line word; -1 is all five.
AURA_STAT_NAMES: dict[int, str] = {0: "Strength", 1: "Agility", 2: "Stamina", 3: "Intellect", 4: "Spirit"}
