"""The Pre-raid BiS page's check of Classic quests against Forever's Game Data API."""
from __future__ import annotations

from typing import Any

import httpx
import pytest

from scripts.wow_prebis.build import check_quests, reward_items, wanted_quests
from scripts.wow_talents.blizzard_api import BlizzardStatic


def test_wanted_quests_are_reward_quests_and_their_chains() -> None:
    items = [{"quests": {"20": []}}]
    quests = [{"questColumns": ["id", "chain"], "quests": {"20": [20, [10, 11]], "99": [99, [98]]}}]

    assert wanted_quests(items, quests) == [10, 11, 20]


def test_reward_items_are_guaranteed_and_pick_one() -> None:
    quest = {"rewards": {"items": {"items": [{"item": {"id": 5}}], "choice_of": [{"item": {"id": 3}}]}}}

    assert reward_items(quest) == [3, 5]
    assert reward_items({"rewards": {}}) == []


def test_quests_the_api_does_not_have_are_listed_apart() -> None:
    class Api:
        def find(self, path: str) -> dict[str, Any] | None:
            return {"rewards": {}} if path == "/data/wow/quest/1" else None

    assert check_quests(Api(), [1, 2]) == ({"1": []}, [2])


def _api(status: int) -> BlizzardStatic:
    def answer(request: httpx.Request) -> httpx.Response:
        if request.url.host == "oauth.battle.net":
            return httpx.Response(200, json={"access_token": "t"})
        return httpx.Response(status, json={"code": status, "type": "BLZWEBAPI", "detail": "x"})

    return BlizzardStatic("id", "secret", transport=httpx.MockTransport(answer))


def test_find_is_none_on_404_and_stops_on_other_failures() -> None:
    with _api(404) as api:
        assert api.find("/data/wow/quest/1") is None
    with _api(500) as api, pytest.raises(SystemExit, match="HTTP 500 code=BLZWEBAPI"):
        api.find("/data/wow/quest/1")
