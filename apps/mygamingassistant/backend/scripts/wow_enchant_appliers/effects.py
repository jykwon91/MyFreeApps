"""An enchant's client wording as stats: the effect lines, or the enchant's name where a line is unworded.

Both say a stat and an amount ("+8 Spell Damage", "Defense +7/Stamina +10/Block Value +15"). A wording
this table doesn't know stops the run: nothing is dropped or guessed.
"""
from __future__ import annotations

import re

#: The client's words for a stat -> the stat key the site scores (``data/statKeys.ts``).
STAT_BY_PHRASE: dict[str, str] = {
    "Healing and Spell Damage": "spell_power",
    "Spell Damage and Healing": "spell_power",
    "Spell Power": "spell_power",
    "Spell Damage": "spell_damage",
    "Healing Spells": "healing",
    "Healing": "healing",
    "Ranged Attack Power": "ranged_attack_power",
    "Attack Power": "attack_power",
    "Attack Speed": "haste_pct",
    "Spell Hit": "spell_hit_pct",
    "Hit": "hit_pct",
    "Dodge": "dodge_pct",
    "Defense Rating": "defense",
    "Defense": "defense",
    "Block Value": "block_value",
    "Mana Regen": "mp5",
    "Mana": "mana",
    "HP": "health",
    "Strength": "strength",
    "Agility": "agility",
    "Stamina": "stamina",
    "Intellect": "intellect",
    "Spirit": "spirit",
    "All Resistances": "all_resistance",
    **{f"{school.title()} Resistance": f"{school}_resistance" for school in ("arcane", "fire", "frost", "nature", "shadow")},
}
ARMOR_PHRASE = "Armor"
UNWORDED_PREFIX = "spell "

_PHRASES = "|".join(sorted(map(re.escape, [*STAT_BY_PHRASE, ARMOR_PHRASE]), key=len, reverse=True))
#: "+8 Strength" or "Strength +8"; percents for the chance stats.
_TERM = re.compile(rf"\+(\d+)%? (?P<after>{_PHRASES})|(?P<before>{_PHRASES}) \+(\d+)%?")
_BETWEEN_TERMS = re.compile(r"(?:\s|/|\band\b|\.)*")


def _terms(text: str) -> list[tuple[str, int]]:
    terms = [(m["after"] or m["before"], int(m[1] or m[4])) for m in _TERM.finditer(text)]
    if not terms or not _BETWEEN_TERMS.fullmatch(_TERM.sub("", text)):
        raise SystemExit(f"Enchant wording this generator can't read: {text!r}")
    return terms


def enchant_stats(name: str, lines: list[str]) -> tuple[str, dict[str, int], int]:
    """``(what it says, stats, armor)``. The lines, unless one is unworded: then the client's name for the enchant."""
    worded = lines and not any(line.startswith(UNWORDED_PREFIX) for line in lines)
    texts = lines if worded else [name]
    stats: dict[str, int] = {}
    armor = 0
    for text in texts:
        for phrase, amount in _terms(text):
            if phrase == ARMOR_PHRASE:
                armor += amount
            else:
                key = STAT_BY_PHRASE[phrase]
                stats[key] = stats.get(key, 0) + amount
    # "+8 Spell Damage" beside "+8 Healing" is what an item calls Spell Power.
    if "spell_damage" in stats and stats["spell_damage"] == stats.get("healing"):
        stats["spell_power"] = stats.pop("spell_damage")
        del stats["healing"]
    return ", ".join(text.rstrip(".") for text in texts), stats, armor
