"""Reading 429 responses safely, and the client's rate-limit wait budget.

A 429 proves Discord refused the request, so whatever the body or header holds
must never turn it into an unexpected error: it reads as a safe wait.
"""
from __future__ import annotations

import logging
from collections.abc import Callable

import httpx
import pytest

from platform_shared.services.discord import DiscordApiError, DiscordRateLimitedError, DiscordRestClient
from platform_shared.services.discord.rate_limit import (
    DEFAULT_RETRY_AFTER_S,
    MAX_RETRY_AFTER_S,
    parse_rate_limit,
)


def _resp(content: bytes, headers: dict[str, str] | None = None) -> httpx.Response:
    return httpx.Response(429, content=content, headers=headers)


@pytest.mark.parametrize(
    ("body", "expected"),
    [
        (b'{"retry_after": 2.5}', 2.5),
        (b'{"retry_after": "3"}', 3.0),
        (b'{"retry_after": 7200}', MAX_RETRY_AFTER_S),
        (b'{"retry_after": 1e15}', MAX_RETRY_AFTER_S),
        (b'{"retry_after": Infinity}', DEFAULT_RETRY_AFTER_S),
        (b'{"retry_after": -Infinity}', DEFAULT_RETRY_AFTER_S),
        (b'{"retry_after": NaN}', DEFAULT_RETRY_AFTER_S),
        (b'{"retry_after": -5}', DEFAULT_RETRY_AFTER_S),
        (b'{"retry_after": 0}', DEFAULT_RETRY_AFTER_S),
        (b'{"retry_after": "soon"}', DEFAULT_RETRY_AFTER_S),
        (b'{"retry_after": true}', DEFAULT_RETRY_AFTER_S),
        (b'{"retry_after": [1]}', DEFAULT_RETRY_AFTER_S),
        (b'{"retry_after": 1e999}', DEFAULT_RETRY_AFTER_S),
        (b"[1, 2]", DEFAULT_RETRY_AFTER_S),
        (b"not json", DEFAULT_RETRY_AFTER_S),
        (b"", DEFAULT_RETRY_AFTER_S),
    ],
)
def test_retry_after_is_always_a_positive_finite_wait_of_at_most_an_hour(body: bytes, expected: float) -> None:
    assert parse_rate_limit(_resp(body))[0] == expected


def test_the_header_is_read_when_the_body_has_nothing_usable() -> None:
    assert parse_rate_limit(_resp(b"{}", {"Retry-After": "4"}))[0] == 4.0
    assert parse_rate_limit(_resp(b'{"retry_after": "x"}', {"Retry-After": "4"}))[0] == 4.0
    assert parse_rate_limit(_resp(b'{"retry_after": 2}', {"Retry-After": "4"}))[0] == 2.0


def test_an_http_date_header_falls_back() -> None:
    header = {"Retry-After": "Wed, 21 Oct 2026 07:28:00 GMT"}
    assert parse_rate_limit(_resp(b"{}", header))[0] == DEFAULT_RETRY_AFTER_S


def test_the_other_fields_read_safely() -> None:
    body = b'{"retry_after": 1, "global": true, "code": 20028, "message": "slow"}'
    assert parse_rate_limit(_resp(body)) == (1.0, True, 20028, "slow")
    assert parse_rate_limit(_resp(b'{"code": "x", "message": null}'))[2:] == (None, "None")
    assert parse_rate_limit(_resp(b"[]")) == (DEFAULT_RETRY_AFTER_S, False, None, "")
    assert parse_rate_limit(_resp(b'{"global": "false"}'))[1] is False


def _client(
    handler: Callable[[httpx.Request], httpx.Response], slept: list[float], budget: float | None
) -> DiscordRestClient:
    async def _sleep(seconds: float) -> None:
        slept.append(seconds)

    return DiscordRestClient(
        "token", transport=httpx.MockTransport(handler), sleep=_sleep, max_rate_limit_wait_s=budget
    )


def _limited(content: bytes, headers: dict[str, str] | None = None) -> Callable[[httpx.Request], httpx.Response]:
    return lambda _request: httpx.Response(429, content=content, headers=headers)


@pytest.mark.parametrize(
    ("content", "headers", "retry_after"),
    [
        (b'{"retry_after": 1e15}', None, MAX_RETRY_AFTER_S),
        (b'{"retry_after": Infinity}', None, DEFAULT_RETRY_AFTER_S),
        (b'{"retry_after": NaN}', None, DEFAULT_RETRY_AFTER_S),
        (b'{"retry_after": -5}', None, DEFAULT_RETRY_AFTER_S),
        (b'{"retry_after": 0}', None, DEFAULT_RETRY_AFTER_S),
        (b'{"retry_after": "3"}', None, 3.0),
        (b'{"retry_after": 7200}', None, MAX_RETRY_AFTER_S),
        (b'{"retry_after": "soon"}', None, DEFAULT_RETRY_AFTER_S),
        (b"{}", {"Retry-After": "Wed, 21 Oct 2026 07:28:00 GMT"}, DEFAULT_RETRY_AFTER_S),
        (b"[1, 2]", None, DEFAULT_RETRY_AFTER_S),
        (b"<html>", None, DEFAULT_RETRY_AFTER_S),
    ],
)
async def test_an_unreadable_429_still_raises_the_rate_limited_error(
    content: bytes, headers: dict[str, str] | None, retry_after: float
) -> None:
    slept: list[float] = []
    async with _client(_limited(content, headers), slept, budget=0.5) as client:
        with pytest.raises(DiscordRateLimitedError) as caught:
            await client.create_message("ch1", {"content": "hi"})
    assert caught.value.retry_after == retry_after
    assert slept == []


async def test_without_a_budget_an_unreadable_429_is_retried_then_a_plain_api_error() -> None:
    slept: list[float] = []
    async with _client(_limited(b'{"retry_after": NaN}'), slept, budget=None) as client:
        with pytest.raises(DiscordApiError) as caught:
            await client.create_message("ch1", {"content": "hi"})
    assert not isinstance(caught.value, DiscordRateLimitedError) and caught.value.status == 429
    assert slept == [DEFAULT_RETRY_AFTER_S] * (DiscordRestClient.MAX_RETRIES - 1)


async def test_a_retry_after_equal_to_the_budget_sleeps_and_retries() -> None:
    calls = 0

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        return httpx.Response(429, json={"retry_after": 3.0}) if calls == 1 else httpx.Response(200, json={"id": "m"})

    slept: list[float] = []
    async with _client(handler, slept, budget=3.0) as client:
        assert (await client.create_message("ch1", {"content": "hi"}))["id"] == "m"
    assert slept == [3.0]


async def test_a_retry_after_just_over_the_budget_raises() -> None:
    slept: list[float] = []
    async with _client(_limited(b'{"retry_after": 3.001}'), slept, budget=3.0) as client:
        with pytest.raises(DiscordRateLimitedError):
            await client.create_message("ch1", {"content": "hi"})
    assert slept == []


async def test_the_logged_retry_after_is_the_requested_value_not_the_sleep_cap(
    caplog: pytest.LogCaptureFixture,
) -> None:
    with caplog.at_level(logging.WARNING):
        async with _client(_limited(b'{"retry_after": 30}'), [], budget=3.0) as client:
            with pytest.raises(DiscordRateLimitedError):
                await client.create_message("ch1", {"content": "hi"})
    assert "retry_after=30.00s" in caplog.text
