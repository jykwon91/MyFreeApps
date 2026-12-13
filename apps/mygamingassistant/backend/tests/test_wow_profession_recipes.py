"""Tests for scripts.wow_profession_recipes: Blizzard's skill tiers → recipe ids and names."""
from __future__ import annotations

from typing import Any

from scripts.wow_profession_recipes.build import profession_recipes


class _Api:
    def __init__(self, answers: dict[str, dict[str, Any]]) -> None:
        self.answers = answers

    def get(self, url: str) -> dict[str, Any]:
        return self.answers[url]


def test_recipes_are_gathered_from_every_category_and_tier_once() -> None:
    api = _Api({
        "/data/wow/profession/197": {"skill_tiers": [{"id": 1}]},
        "/data/wow/profession/197/skill-tier/1": {"categories": [
            {"recipes": [{"id": 9, "name": "Robe"}]},
            {"recipes": [{"id": 2, "name": "Bolt"}, {"id": 9, "name": "Robe"}]},
        ]},
    })
    assert profession_recipes(api, 197) == [[2, "Bolt"], [9, "Robe"]]
