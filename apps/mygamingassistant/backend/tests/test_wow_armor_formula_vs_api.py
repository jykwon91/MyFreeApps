"""``armor_value`` against the armor Blizzard's item API lists, for real items.

``data/wow_armor_api_items.json`` holds each item's ItemSparse/Item row and the budget-table rows for its
level, taken from the Forever client, beside the armor the API gave (EXTRA_ARMOR included). The groups
cover each way an item can carry extra armor: ``QualityModifier`` with no stat line (the API shows none),
a stat line with and without a modifier, and items with neither.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from scripts.wow_items.formula import BudgetTables, armor_value, bonus_armor

FIXTURE = json.loads((Path(__file__).parent / "data" / "wow_armor_api_items.json").read_text(encoding="utf-8"))


def _by_level(table: dict[str, dict[str, str]]) -> dict[int, dict[str, str]]:
    return {int(k): v for k, v in table.items()}


@pytest.fixture(scope="module")
def tables() -> BudgetTables:
    raw = FIXTURE["tables"]
    return BudgetTables(
        rand_prop_points=_by_level(raw["rand_prop_points"]),
        armor_quality=_by_level(raw["armor_quality"]),
        armor_shield=_by_level(raw["armor_shield"]),
        armor_total=_by_level(raw["armor_total"]),
        armor_location=_by_level(raw["armor_location"]),
        damage={},
    )


CASES: list[dict[str, Any]] = FIXTURE["items"]


@pytest.mark.parametrize("case", CASES, ids=lambda c: f"{c['sparse']['ID']}-{c['sparse']['Display_lang']}")
def test_armor_matches_the_api(case: dict[str, Any], tables: BudgetTables) -> None:
    assert armor_value(case["sparse"], case["item"], tables) == case["apiArmor"]


def test_a_quality_modifier_without_an_extra_armor_line_adds_nothing(tables: BudgetTables) -> None:
    # Volcanic Leggings: QualityModifier 80, no stat line. The API lists the base armor alone.
    case = next(c for c in CASES if c["sparse"]["ID"] == "15054")
    assert case["sparse"]["QualityModifier"] == "80"
    assert bonus_armor(case["sparse"], tables) == 0
    assert armor_value(case["sparse"], case["item"], tables) == 124


def test_the_extra_armor_line_is_priced_from_the_budget_not_the_modifier(tables: BudgetTables) -> None:
    # Elven Chain Wristguards: QualityModifier 100 but the stat line prices to 150, and the API shows 150.
    case = next(c for c in CASES if c["sparse"]["ID"] == "269501")
    assert case["sparse"]["QualityModifier"] == "100"
    assert bonus_armor(case["sparse"], tables) == 150
