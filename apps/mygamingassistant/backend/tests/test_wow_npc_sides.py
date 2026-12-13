"""Tests for ``scripts/wow_npc_sides``: which NPCs it looks up and which quest-line names it overrides."""
from scripts.wow_npc_sides.build import by_side, named_keys, step_givers
from scripts.wow_npc_sides.quest_sides import quest_npc_sides

DOC = {
    "questColumns": ["side", "givers", "enders"],
    "giverColumns": ["kind", "id", "name"],
    "quests": {
        # Both sides start it, and the first listed is the Horde's.
        "1": ["N", [["npc", 10, "Horde Npc"], ["npc", 20, "Alliance Npc"]], ["npc:30"]],
        "2": ["A", [["npc", 20, "Alliance Npc"]], []],
        "3": ["N", [["item", 5, "A Letter"]], ["object:7"]],
    },
}
SIDES = {"npc:10": "H", "npc:20": "A"}


def test_named_keys_are_the_givers_and_enders_but_not_items() -> None:
    assert named_keys([DOC]) == {"npc:10", "npc:20", "npc:30", "object:7"}


def test_step_givers_only_where_the_first_listed_is_not_enough() -> None:
    assert step_givers([DOC], SIDES) == {"1": [["Alliance Npc", "A"], ["Horde Npc", "H"]]}


def test_by_side_lists_ids_and_shuts_nobody_out_of_a_hostile_npc() -> None:
    assert by_side({"npc:20": "A", "npc:3": "", "object:7": "H"}) == {
        "npc": {"A": [20], "H": [], "N": [3]},
        "object": {"A": [], "H": [7], "N": []},
    }


def test_quest_npc_sides_narrows_by_the_givers_then_the_enders_of_a_neutral_quest() -> None:
    npc_file = {"npc": {"A": [20, 30], "H": [10], "N": []}, "object": {"A": [], "H": [], "N": []}}
    # Quest 1 has a giver for each side and an Alliance ender: the ender decides.
    assert quest_npc_sides([DOC], npc_file) == {1: "A", 2: "A"}
