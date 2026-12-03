"""The reputation rewards build: faction sides, reward rows, Classic-only items and how standing is earned."""
from __future__ import annotations

from typing import Any

from scripts.wow_reputation.rewards import (
    KillTarget,
    classic_rewards,
    dropped_reputation,
    earn_kills,
    earn_quests,
    earn_summary,
    faction_side,
    forever_rewards,
    recipe_index,
)

# Race masks as the client stores them (signed 32-bit): Alliance races first, Horde second.
ALLIANCE_MASK = "-1321907123"
HORDE_MASK = "1309324210"


def _faction(*entries: tuple[str, str]) -> dict[str, str]:
    row = {}
    for i, (mask, base) in enumerate(entries):
        row[f"ReputationRaceMasks{i}_0"] = mask
        row[f"ReputationBase_{i}"] = base
    return row


def test_a_faction_one_side_starts_hated_at_belongs_to_the_other_side() -> None:
    assert faction_side(_faction((ALLIANCE_MASK, "0"), (HORDE_MASK, "-42000"))) == "alliance"
    assert faction_side(_faction((HORDE_MASK, "0"), (ALLIANCE_MASK, "-42000"))) == "horde"
    # Kirin Tor: only the original Alliance races in the first mask, the Horde ones Hated.
    assert faction_side(_faction(("77", "0"), (HORDE_MASK, "-42000"))) == "alliance"


def test_a_faction_every_race_may_earn_has_no_side() -> None:
    assert faction_side(_faction(("-1", "0"))) is None
    # Nightclaw Druids: the races are split over two entries, neither Hated.
    assert faction_side(_faction(("0", "0"), ("255", "0"))) is None


SPARSE = [
    {"ID": "17017", "Display_lang": "Pattern: Flarecore Mantle", "OverallQualityID": "1", "MinFactionID": "59",
     "MinReputation": "5", "InventoryType": "0", "AllowableClass": "-1", "AllowableRace_0": "-1", "BuyPrice": "180000",
     "Bonding": "1", "RequiredSkill": "197", "RequiredSkillRank": "300"},
    {"ID": "20041", "Display_lang": "Highlander's Plate Girdle", "OverallQualityID": "4", "MinFactionID": "509",
     "MinReputation": "6", "InventoryType": "6", "AllowableClass": "3", "AllowableRace_0": "77", "BuyPrice": "0",
     "Bonding": "1", "RequiredSkill": "0", "RequiredSkillRank": "0"},
    {"ID": "100", "Display_lang": "No reputation", "MinFactionID": "0"},
    {"ID": "101", "Display_lang": "Unknown faction", "MinFactionID": "9999", "MinReputation": "4"},
    {"ID": "4996", "Display_lang": "Test Item 1", "MinFactionID": "59", "MinReputation": "5"},
    {"ID": "102", "Display_lang": "Old Thorium Belt", "MinFactionID": "59", "MinReputation": "5", "Flags_0": "16"},
]
ITEMS = {17017: {"ClassID": "9", "SubclassID": "2"}, 20041: {"ClassID": "4", "SubclassID": "4"}}
RECIPES = {17017: [20848, "Flarecore Mantle", 16980]}


def test_forever_rewards_keep_real_items_asking_a_known_faction_with_their_recipe() -> None:
    rows = forever_rewards(SPARSE, ITEMS, {59, 509}, RECIPES)
    assert rows == [
        [17017, "Pattern: Flarecore Mantle", 1, 59, "Honored", 9, 2, 0, None, None, 180000, True, 197, 300,
         [20848, "Flarecore Mantle", 16980]],
        [20041, "Highlander's Plate Girdle", 4, 509, "Revered", 4, 4, 6, ["warrior", "paladin"], "alliance", None, True,
         None, None, None],
    ]


CLASSIC_ITEMS: list[dict[str, Any]] = [
    {"entry": 22685, "name": "Pattern: Glacial Cloak", "Quality": 4, "RequiredReputationFaction": 529,
     "RequiredReputationRank": 6, "class": 9, "subclass": 2, "InventoryType": 0, "AllowableClass": -1,
     "AllowableRace": -1, "BuyPrice": 0, "bonding": 1, "RequiredSkill": 197, "RequiredSkillRank": 300},
    {"entry": 17017, "name": "Pattern: Flarecore Mantle", "RequiredReputationFaction": 59, "RequiredReputationRank": 5},
    {"entry": 18169, "name": "Flame Mantle of the Dawn", "RequiredReputationFaction": 529, "RequiredReputationRank": 7},
    {"entry": 2, "name": "No reputation", "RequiredReputationFaction": 0},
]


def test_classic_rewards_are_only_the_items_forever_doesnt_have() -> None:
    rows = classic_rewards(CLASSIC_ITEMS, {17017, 18169, 2}, {})
    assert [r[0] for r in rows] == [22685]
    assert rows[0][3:5] == [529, "Revered"]
    assert rows[0][12:14] == [197, 300]


def test_dropped_reputation_counts_classic_items_forever_shows_without_one() -> None:
    assert dropped_reputation(CLASSIC_ITEMS, {17017}, {17017, 18169, 2}) == [18169]


def test_recipe_index_skips_files_without_recipes_and_keeps_the_first_teacher() -> None:
    crafting = {
        "mining": {"smelts": []},
        "tailoring": {"recipes": [
            {"spell": 1, "name": "A", "learn": {"itemId": 50}, "creates": {"id": 60}},
            {"spell": 2, "name": "B", "learn": {"itemId": 50}},
            {"spell": 3, "name": "Enchant", "learn": {"itemId": 51}},
            {"spell": 4, "name": "Trainer", "learn": {"source": "trainer"}},
        ]},
    }
    assert recipe_index(crafting) == {50: [1, "A", 60], 51: [3, "Enchant", None]}


LISTED = {
    8460: [8460, "Timbermaw Ally", 48, 50, "N", ""],
    8461: [8461, "Deadwood of the North", 55, 55, "N", ""],
}


def test_earn_quests_lists_placed_quests_most_reputation_first() -> None:
    quests = [
        {"entry": 8461, "RewRepFaction1": 576, "RewRepValue1": 150},
        {"entry": 8460, "RewRepFaction1": 576, "RewRepValue1": 350, "RewRepFaction2": 529, "RewRepValue2": -25},
        {"entry": 9999, "RewRepFaction1": 576, "RewRepValue1": 900},  # no giver on the map
    ]
    assert earn_quests(quests, LISTED, {576, 529}) == {
        576: [[8460, "Timbermaw Ally", 50, "N", 350], [8461, "Deadwood of the North", 55, "N", 150]],
    }


TARGETS = {
    1: KillTarget("Deadwood Warrior", 48, 49, [1448, 49.7, 88.2], 30, ""),
    2: KillTarget("Overlord Ror", 51, 51, [1448, 48.2, 94.3], 1, ""),
    3: KillTarget("Scholomance Acolyte", 58, 59, None, 0, "Scholomance"),
    4: KillTarget("Scholomance Necromancer", 59, 60, None, 0, "Scholomance"),
    5: KillTarget("Stormpike Guard", 60, 60, [1416, 50.0, 50.0], 5, ""),
}


def test_earn_kills_puts_farmable_creatures_first_and_groups_instances() -> None:
    rows = [
        {"creature_id": 2, "RewOnKillRepFaction1": 576, "RewOnKillRepValue1": 25, "MaxStanding1": 7},
        {"creature_id": 1, "RewOnKillRepFaction1": 576, "RewOnKillRepValue1": 5, "MaxStanding1": 5},
        {"creature_id": 3, "RewOnKillRepFaction1": 529, "RewOnKillRepValue1": 50, "MaxStanding1": 7},
        {"creature_id": 4, "RewOnKillRepFaction1": 529, "RewOnKillRepValue1": 20, "MaxStanding1": 6},
        {"creature_id": 5, "RewOnKillRepFaction1": 509, "RewOnKillRepValue1": 10, "MaxStanding1": 7,
         "RewOnKillRepFaction2": 510, "RewOnKillRepValue2": 10, "MaxStanding2": 7, "TeamDependent": 1},
        {"creature_id": 77, "RewOnKillRepFaction1": 576, "RewOnKillRepValue1": 5},  # never spawned
    ]
    kills, instances = earn_kills(rows, TARGETS.get, {576, 529, 509, 510})
    assert kills[576] == [
        [1, "Deadwood Warrior", 48, 49, 5, "Honored", "N", 1448, 49.7, 88.2],
        [2, "Overlord Ror", 51, 51, 25, "Exalted", "N", 1448, 48.2, 94.3],
    ]
    assert instances == {529: [["Scholomance", 2, 50, "Exalted"]]}
    assert kills[509][0][6] == "A" and kills[510][0][6] == "H"
    summary = earn_summary({}, kills, instances)
    assert summary["529"] == {"quests": [], "questCount": {"A": 0, "H": 0}, "kills": [],
                              "killCount": {"A": 0, "H": 0}, "instances": [["Scholomance", 2, 50, "Exalted"]]}
    assert summary["576"]["killCount"] == {"A": 2, "H": 2}


def test_earn_summary_keeps_each_sides_top_quests() -> None:
    horde = [[i, f"Horde {i}", 50, "H", 500 - i] for i in range(6)]
    alliance = [[10 + i, f"Alliance {i}", 50, "A", 400 - i] for i in range(6)]
    summary = earn_summary({576: horde + alliance}, {}, {})["576"]
    assert [q[0] for q in summary["quests"]] == [0, 1, 2, 3, 4, 10, 11, 12, 13, 14]
    assert summary["questCount"] == {"A": 6, "H": 6}
