"""Tests for scripts.wow_quest_rewards: Blizzard's quests → the gear they reward."""
from __future__ import annotations

from typing import Any

import pytest

from scripts.wow_quest_rewards.build import quest_entry, quest_ids, read_quests
from scripts.wow_talents.blizzard_api import BlizzardServerError

GEAR = frozenset({10, 20})


def _item(item_id: int) -> dict[str, Any]:
    return {"item": {"id": item_id}}


def test_an_entry_keeps_gear_rewards_and_reputation_bands() -> None:
    dawn = {"faction": {"id": 529, "name": "Argent Dawn"}}
    entry = quest_entry({
        "id": 9222, "title": "Epic Armaments", "type": {"name": "Raid"},
        "requirements": {"classes": [{"id": 9, "name": "Warlock"}], "faction": {"type": "ALLIANCE"},
                         "reputations": [{**dawn, "min_reputation": 3000}, {**dawn, "max_reputation": 8999}]},
        "rewards": {"items": {"items": [_item(10), _item(99)], "choice_of": [_item(20)]}},
    }, GEAR)
    assert entry == {
        "id": 9222, "title": "Epic Armaments", "minLevel": None, "faction": "alliance", "classes": ["warlock"],
        "reputations": [{"id": 529, "name": "Argent Dawn", "min": 3000, "max": 8999}], "type": "Raid",
        "items": [10], "choices": [20],
    }


def test_a_quest_with_no_gear_is_left_out() -> None:
    assert quest_entry({"id": 1, "title": "A", "rewards": {"items": {"items": [_item(99)]}}}, GEAR) is None
    assert quest_entry({"id": 1, "title": "A"}, GEAR) is None


class _Api:
    def __init__(self, answers: dict[str, dict[str, Any]]) -> None:
        self.answers = answers

    def get(self, url: str) -> dict[str, Any]:
        return self.answers[url]

    def find(self, path: str) -> dict[str, Any] | None:
        return self.answers.get(path)


def test_quest_ids_are_gathered_from_areas_categories_and_types_once() -> None:
    api = _Api({
        "/data/wow/quest/area/index": {"areas": [{"id": 1}, {"id": 2}]},
        "/data/wow/quest/area/1": {"quests": [{"id": 7}, {"id": 5}]},
        "/data/wow/quest/category/index": {"categories": [{"id": 61}]},
        "/data/wow/quest/category/61": {"quests": [{"id": 7}, {"id": 9}]},
        "/data/wow/quest/type/index": {"types": []},
    })
    assert quest_ids(api) == [5, 7, 9]


class _Flaky:
    def __init__(self, broken: set[int]) -> None:
        self.broken = broken

    def find(self, path: str) -> dict[str, Any] | None:
        quest_id = int(path.rsplit("/", 1)[1])
        if quest_id in self.broken:
            raise BlizzardServerError("HTTP 500")
        return {"id": quest_id}


def test_a_quest_blizzard_fails_on_is_recorded_and_the_rest_are_read() -> None:
    quests, unreadable = read_quests(_Flaky({3}), list(range(100)))  # type: ignore[arg-type]
    assert unreadable == [3] and len(quests) == 99


def test_an_api_that_fails_widely_writes_nothing() -> None:
    with pytest.raises(SystemExit, match="failed on 10 of 100"):
        read_quests(_Flaky(set(range(10))), list(range(100)))  # type: ignore[arg-type]
