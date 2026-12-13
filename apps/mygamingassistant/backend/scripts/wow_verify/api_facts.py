"""A ``/data/wow/item/{id}`` answer in the same field names as ``claims.py``."""
from __future__ import annotations

from typing import Any

from scripts.wow_gear.build import REPUTATION_RANKS

# inventory_type.type -> the site's slot (``SLOT_BY_INVENTORY_TYPE``'s names).
SLOT_BY_API_TYPE: dict[str, str] = {
    "HEAD": "head", "NECK": "neck", "SHOULDER": "shoulder", "BODY": "shirt", "CHEST": "chest",
    "ROBE": "chest", "WAIST": "waist", "LEGS": "legs", "FEET": "feet", "WRIST": "wrist",
    "HAND": "hands", "FINGER": "finger", "TRINKET": "trinket", "WEAPON": "one_hand",
    "SHIELD": "off_hand", "RANGED": "ranged", "CLOAK": "back", "TWOHWEAPON": "two_hand",
    "TABARD": "tabard", "WEAPONMAINHAND": "main_hand", "WEAPONOFFHAND": "off_hand",
    "HOLDABLE": "held_in_off_hand", "THROWN": "thrown", "RANGEDRIGHT": "ranged", "RELIC": "relic",
}

# preview_item.stats[].type.type -> the compare page's stat key (``app/services/wow/stat_keys.py``).
STAT_KEY_BY_API_TYPE: dict[str, str] = {
    "MANA": "mana", "HEALTH": "health", "AGILITY": "agility", "STRENGTH": "strength",
    "INTELLECT": "intellect", "SPIRIT": "spirit", "STAMINA": "stamina",
    "DEFENSE_SKILL_RATING": "defense", "DODGE_RATING": "dodge_rating", "PARRY_RATING": "parry_rating",
    "BLOCK_RATING": "block_rating", "HIT_RATING": "hit_rating", "CRIT_RATING": "crit_rating",
    "HASTE_RATING": "haste_rating", "EXPERTISE_RATING": "expertise_rating", "ATTACK_POWER": "attack_power",
    "RANGED_ATTACK_POWER": "ranged_attack_power", "SPELL_HEALING_DONE": "healing",
    "SPELL_DAMAGE_DONE": "spell_damage", "MANA_REGENERATION": "mp5", "SPELL_POWER": "spell_power",
    "SPELL_PENETRATION": "spell_penetration", "BLOCK_VALUE": "block_value",
    "FIRE_RESISTANCE": "fire_resistance", "FROST_RESISTANCE": "frost_resistance",
    "SHADOW_RESISTANCE": "shadow_resistance", "NATURE_RESISTANCE": "nature_resistance",
    "ARCANE_RESISTANCE": "arcane_resistance", "BONUS_STAT_HOLY_DAMAGE_DONE": "holy_spell_damage",
    "BONUS_STAT_FIRE_DAMAGE_DONE": "fire_spell_damage", "BONUS_STAT_NATURE_DAMAGE_DONE": "nature_spell_damage",
    "BONUS_STAT_FROST_DAMAGE_DONE": "frost_spell_damage", "BONUS_STAT_SHADOW_DAMAGE_DONE": "shadow_spell_damage",
    "BONUS_STAT_ARCANE_DAMAGE_DONE": "arcane_spell_damage",
}
# Armor the API lists beside the base value; the tooltip total (and the site's) is the two together.
_BONUS_ARMOR_TYPE = "EXTRA_ARMOR"


def _reputation(preview: dict[str, Any]) -> list[str] | None:
    asked = preview.get("requirements", {}).get("reputation")
    if not asked:
        return None
    return [asked["faction"]["name"], REPUTATION_RANKS[asked["min_reputation_level"]]]


def _weapon(preview: dict[str, Any]) -> list[float] | None:
    weapon = preview.get("weapon")
    # Ammunition lists the damage it adds but no attack speed: it has no weapon line of its own.
    if not weapon or "attack_speed" not in weapon:
        return None
    damage = weapon["damage"]
    return [damage["min_value"], damage["max_value"], weapon["attack_speed"]["value"] / 1000]


def _stats(preview: dict[str, Any]) -> dict[str, int]:
    """Stats by the site's key; a type the site has no key for is left out, as the item generator does."""
    stats: dict[str, int] = {}
    for stat in preview.get("stats", []):
        key = STAT_KEY_BY_API_TYPE.get(stat.get("type", {}).get("type"))
        if key is not None:
            stats[key] = stats.get(key, 0) + stat["value"]
    return stats


def _armor(preview: dict[str, Any]) -> int | None:
    armor = preview.get("armor")
    bonus = sum(
        stat["value"] for stat in preview.get("stats", []) if stat.get("type", {}).get("type") == _BONUS_ARMOR_TYPE
    )
    if armor:
        return armor["value"] + bonus
    return bonus or None


def api_facts(body: dict[str, Any]) -> dict[str, Any]:
    preview = body.get("preview_item", {})
    return {
        "name": body["name"],
        "quality": body["quality"]["type"].lower(),
        "slot": SLOT_BY_API_TYPE.get(body["inventory_type"]["type"]),
        "itemLevel": body["level"],
        "requiredLevel": body["required_level"],
        "armor": _armor(preview),
        "weapon": _weapon(preview),
        "stats": _stats(preview),
        "price": body["purchase_price"],
        "reputation": _reputation(preview),
    }
