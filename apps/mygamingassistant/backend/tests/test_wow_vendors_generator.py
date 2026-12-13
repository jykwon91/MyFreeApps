"""The Vendors page build: which items and vendors it lists, and what each asks of the buyer."""
from __future__ import annotations

from typing import Any

from scripts.wow_vendors.build import (
    classic_asks,
    item_rows,
    offers,
    rank_gated,
    vendor_conditions,
    vendor_gate,
)

FACTIONS = {509: "The League of Arathor", 510: "The Defilers", 730: "Stormpike Guard", 889: "Warsong Outriders"}
FACTION_SIDES = {509: "alliance", 510: "horde", 730: "alliance", 889: "horde"}


def _condition(kind: int, v1: int = 0, v2: int = 0, v3: int = 0, v4: int = 0) -> dict[str, str]:
    return {"type": str(kind), "value1": str(v1), "value2": str(v2), "value3": str(v3), "value4": str(v4)}


def test_rank_gear_is_left_out() -> None:
    rows = [{"ID": "16369", "RequiredPVPRank": "16"}, {"ID": "3428", "RequiredPVPRank": "0"}, {"ID": "7"}]
    assert rank_gated(rows) == {16369}


def test_item_rows_keep_the_forever_price_and_standing() -> None:
    rows = [
        {"ID": "20162", "BuyPrice": "87549", "MinFactionID": "509", "MinReputation": "6"},
        # A standing with no faction means nothing.
        {"ID": "3428", "BuyPrice": "70", "MinFactionID": "0", "MinReputation": "4"},
        {"ID": "1", "BuyPrice": "5", "MinFactionID": "0", "MinReputation": "0"},
    ]
    assert item_rows(rows, {20162, 3428}, FACTIONS) == {
        "3428": [70, "", 0],
        "20162": [87549, "The League of Arathor", 6],
    }


def test_a_vendor_gate_follows_groups_and_marks_events() -> None:
    conditions = {
        1: _condition(5, 889, 6),
        2: _condition(8, 7001),
        3: _condition(12, 2),
        4: _condition(-2, 1, 2),
        5: _condition(-1, 4, 3),
    }
    assert vendor_gate(conditions, 4) == ([(889, 6)], [7001], False)
    assert vendor_gate(conditions, 5) == ([(889, 6)], [7001], True)
    assert vendor_gate(conditions, 0) == ([], [], False)


def test_vendor_conditions_come_from_the_npc_and_its_template() -> None:
    gates = vendor_conditions(
        [{"entry": "10", "item": "100", "condition_id": "1"}, {"entry": "10", "item": "101", "condition_id": "0"}],
        [{"entry": "7", "item": "102", "condition_id": "2"}],
        [{"Entry": "11", "VendorTemplateId": "7"}, {"Entry": "12", "VendorTemplateId": "0"}],
    )
    assert gates == {(10, 100): 1, (11, 102): 2}


class _Sources:
    def __init__(self, rows: dict[int, list[tuple[int, int, int, int]]], sides: dict[int, str]) -> None:
        self._rows = rows
        self._sides = sides

    def offers(self, item: int) -> list[tuple[int, int, int, int]]:
        return self._rows.get(item, [])

    def side(self, npc_id: int) -> str:
        return self._sides[npc_id]


def test_offers_keep_the_standing_the_vendors_side_can_earn() -> None:
    conditions = {1: _condition(-2, 2, 3), 2: _condition(5, 509, 5), 3: _condition(5, 510, 5), 4: _condition(12, 1)}
    sources: Any = _Sources(
        {100: [(1, 0, 0, 1), (2, 1, 60, 1)], 101: [(1, 0, 0, 4)]},
        {1: "A", 2: "H"},
    )
    sold, npcs = offers(sources, [101, 100], conditions, FACTIONS, {}, FACTION_SIDES)
    assert sold == {
        "100": [
            [1, 0, 0, [["The League of Arathor", 5]], []],
            [2, 1, 60, [["The Defilers", 5]], []],
        ],
    }
    assert npcs == {1, 2}


def test_classic_asks_only_where_forever_asks_nothing() -> None:
    templates: list[dict[str, Any]] = [
        {"entry": "19029", "RequiredReputationFaction": "730", "RequiredReputationRank": "7"},
        {"entry": "20162", "RequiredReputationFaction": "509", "RequiredReputationRank": "6"},
        {"entry": "3428", "RequiredReputationFaction": "0", "RequiredReputationRank": "0"},
    ]
    forever = {"19029": [1, "", 0], "20162": [1, "The League of Arathor", 6], "3428": [1, "", 0]}
    assert classic_asks(templates, forever, FACTIONS) == {"19029": ["Stormpike Guard", 7]}
