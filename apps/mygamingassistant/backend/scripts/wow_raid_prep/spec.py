"""Hand-curated inputs of the Raid preparation page: the attunement quests Blizzard's raid article names.

Source: https://news.blizzard.com/en-us/article/24303009 ("raid overview: locations, raid sizes and
attunement"). ``build.py`` checks every quest id against Blizzard's Game Data API and stops if the API's
title differs from the article's.
"""
from __future__ import annotations

# The raids Blizzard has announced as open, keyed like the Discord bot's raid catalog.
OPEN_RAIDS: tuple[str, ...] = ("barrow_deeps", "hyjal_summit", "onyxia")

# (quest id, title). A None id is a step the article names that no quest data we have lists.
ONYXIA_ATTUNEMENT: dict[str, list[tuple[int | None, str]]] = {
    "A": [
        (4182, "Dragonkin Menace"),
        (4183, "The True Masters"),
        (4184, "The True Masters"),
        (4185, "The True Masters"),
        (4186, "The True Masters"),
        (4223, "The True Masters"),
        (4224, "The True Masters"),
        (4241, "Marshal Windsor"),
        (4242, "Abandoned Hope"),
        (4264, "A Crumpled Up Note"),
        (4282, "A Shred of Hope"),
        (4322, "Jail Break!"),
        (6402, "Stormwind Rendezvous"),
        (6403, "The Great Masquerade"),
        (6501, "The Dragon's Eye"),
        (6502, "Drakefire Amulet"),
    ],
    "H": [
        (None, "Blood and Thunder"),
        (4903, "Warlord's Command"),
        (4941, "Eitrigg's Wisdom"),
        (4974, "For The Horde!"),
        (6566, "What the Wind Carries"),
        (6567, "The Champion of the Horde"),
        (6568, "The Testament of Rexxar"),
        (6569, "Oculus Illusions"),
        (6570, "Emberstrife"),
        (6582, "The Test of Skulls, Scryer"),
        (6583, "The Test of Skulls, Somnus"),
        (6584, "The Test of Skulls, Chronalis"),
        (6585, "The Test of Skulls, Axtroz"),
        (6601, "Ascension..."),
        (6602, "Blood of the Black Dragon Champion"),
    ],
}

# The Drakefire Amulet: every Onyxia raider carries it (not equipped).
ONYXIA_KEY_ITEM = 16309

HYJAL_SUMMIT_MAP = 2981
BARROW_DEEPS_MAP = 3052
ONYXIA_MAP = 249
# Raid maps in the client that are one of the open raids.
OPEN_RAID_MAPS: frozenset[int] = frozenset({HYJAL_SUMMIT_MAP, BARROW_DEEPS_MAP, ONYXIA_MAP})
RAID_INSTANCE_TYPE = 2
