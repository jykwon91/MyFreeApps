"""The item lookups: token, 404s, rate limits and what a failure reports."""
from __future__ import annotations

import logging
from collections.abc import Callable

import httpx
import pytest

from scripts.wow_verify.item_api import ForeverItemApi
from scripts.wow_verify.item_lookup_error import ItemLookupError

NAMESPACE = {"Battlenet-Namespace": "static-1.60.1_70399-forever-us"}
TOKEN = httpx.Response(200, json={"access_token": "t", "expires_in": 86399})


def api(item: Callable[[httpx.Request], httpx.Response], waits: list[float]) -> ForeverItemApi:
    def handler(request: httpx.Request) -> httpx.Response:
        return TOKEN if request.url.host == "oauth.battle.net" else item(request)

    async def sleep(seconds: float) -> None:
        waits.append(seconds)

    return ForeverItemApi("id", "secret", transport=httpx.MockTransport(handler), sleep=sleep)


async def test_found_and_missing_items_and_the_build() -> None:
    def item(request: httpx.Request) -> httpx.Response:
        assert request.url.params["namespace"] == "static-forever-us"
        if request.url.path.endswith("/2"):
            return httpx.Response(404, json={"code": 404, "type": "BLZWEBAPI00000404"}, headers=NAMESPACE)
        return httpx.Response(200, json={"id": 1}, headers=NAMESPACE)

    answers = await api(item, []).fetch([1, 2, 1])
    assert answers.api_build == "1.60.1.70399"
    assert answers.items == {1: {"id": 1}, 2: None}


async def test_a_rate_limit_waits_as_long_as_blizzard_says() -> None:
    answers = [httpx.Response(429, headers={"Retry-After": "7"}), httpx.Response(200, json={}, headers=NAMESPACE)]
    waits: list[float] = []
    await api(lambda _r: answers.pop(0), waits).fetch([1])
    assert 7 in waits


async def test_a_limit_that_does_not_lift_fails_with_the_status(caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level(logging.WARNING), pytest.raises(ItemLookupError) as failure:
        await api(lambda _r: httpx.Response(429), []).fetch([1])
    assert failure.value.status_code == 429
    assert "HTTP 429" in caplog.text


async def test_a_refusal_is_not_retried_and_reports_blizzards_code(caplog: pytest.LogCaptureFixture) -> None:
    calls: list[str] = []

    def item(request: httpx.Request) -> httpx.Response:
        calls.append(request.url.path)
        return httpx.Response(403, json={"code": 403, "type": "BLZWEBAPI00000403", "detail": "Forbidden"})

    with caplog.at_level(logging.ERROR), pytest.raises(ItemLookupError) as failure:
        await api(item, []).fetch([1])
    assert (failure.value.status_code, failure.value.code, len(calls)) == (403, "BLZWEBAPI00000403", 1)
    assert "BLZWEBAPI00000403" in caplog.text


async def test_answers_from_two_builds_are_refused() -> None:
    def item(request: httpx.Request) -> httpx.Response:
        build = "70399" if request.url.path.endswith("/1") else "71037"
        return httpx.Response(200, json={}, headers={"Battlenet-Namespace": f"static-1.60.1_{build}-forever-us"})

    with pytest.raises(ItemLookupError, match="one static data build"):
        await api(item, []).fetch([1, 2])


def test_it_needs_credentials() -> None:
    with pytest.raises(ItemLookupError, match="BLIZZARD_CLIENT_ID"):
        ForeverItemApi("", "")
