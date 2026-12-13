"""Tests for ``scripts/wow_npc_sides``: which NPCs it looks up and which quest-line names it overrides."""
from scripts.wow_npc_sides.build import by_side, named_keys, step_givers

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
