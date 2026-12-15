"""Where the enchant items that no profession makes come from. Phase 1's sources only.

Turn-in items and counts, reputation and level are read from the cmangos Classic dump; this file only says
which quests and vendors belong to which source, and what backs each one for Forever.
"""
from __future__ import annotations

from dataclasses import dataclass

#: wowhandbook's Forever head and leg enchant guide (6 Dec 2026): both NPCs and their turn-ins.
FOREVER_LIBRAM_GUIDE = "https://wowhandbook.com/news/wow-forever-head-leg-enchants-libram-guide/"


@dataclass(frozen=True)
class QuestSource:
    kind: str
    area: str
    quests: tuple[int, ...]
    #: A source that says it works this way in Forever; None = Classic data only.
    forever_citation: str | None = None


QUEST_SOURCES = (
    QuestSource("arcanum", "Dire Maul", (7483, 7484, 7485), FOREVER_LIBRAM_GUIDE),
    QuestSource("lesserArcanum", "Burning Steppes", (4463, 4481, 4482, 4483, 4484), FOREVER_LIBRAM_GUIDE),
    QuestSource("zulgurub", "Zul'Gurub", tuple(range(8184, 8193))),
    QuestSource("signet", "Zul'Gurub", (8246,)),
)

#: Sold by a faction's quartermasters: (kind, faction id). The vendors and the standing come from the dump.
VENDOR_KIND = "mantle"
VENDOR_FACTION = 529
VENDOR_AREA = "Argent Dawn"

FACTION_NAMES = {270: "Zandalar Tribe", 529: "Argent Dawn"}
#: A quest's RequiredMinRepValue -> the standing it starts.
STANDING_BY_REPUTATION = {3000: "Friendly", 9000: "Honored", 21000: "Revered", 42000: "Exalted"}
#: item_template.RequiredReputationRank -> standing.
STANDING_BY_RANK = {4: "Friendly", 5: "Honored", 6: "Revered", 7: "Exalted"}
