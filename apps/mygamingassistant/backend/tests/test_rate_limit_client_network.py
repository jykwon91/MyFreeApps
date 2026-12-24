"""Sign-in limits and every public WoW limit key on the caller's network and its IPv6 /48.

Each public limiter is driven through the route (or dependency) that charges it,
with the work behind it replaced by an error the probe ignores, so what is left
is the limit: one budget per /64, one shared budget per /48, and a different
/48 untouched.
"""
from __future__ import annotations

import json
from collections.abc import Awaitable, Callable, Iterator
from unittest.mock import AsyncMock, patch

import pytest
from fastapi import HTTPException, Request, Response
from platform_shared.core.client_network import client_network_key
from platform_shared.core.rate_limit import ClientNetworkLimiter
from platform_shared.testing.client_network_assertions import (
    assert_client_network_limiters,
    assert_one_budget_per_ipv6_48,
    assert_one_budget_per_ipv6_64,
)
from platform_shared.testing.client_request import client_request
from sqlalchemy.ext.asyncio import AsyncSession

from app.api import discord_interactions, raid_web, wow_characters, wow_chat, wow_features, wow_guilds, wow_items, wow_prices
from app.core.config import settings
from app.core import rate_limit
from app.core.rate_limit import check_with_retry_after, login_limiter, totp_limiter
from app.core.wow_guild import GUILD_SLUG
from app.services.wow.character import character_lookup_service
from app.services.wow.chat import chat_service
from app.services.wow.guild import guild_refresh_service, guild_view_service
from app.services.wow.prices import price_refresh_now_service

Charge = Callable[[Request], Awaitable[None]]

_LIMITERS = (
    wow_characters.character_limiter,
    wow_characters.character_render_limiter,
    wow_characters.character_quests_limiter,
    wow_items.item_extract_limiter,
    wow_features.submit_hourly_limiter,
    wow_features.submit_daily_limiter,
    wow_features.vote_limiter,
    wow_guilds.guild_limiter,
    wow_guilds.guild_refresh_limiter,
    wow_chat.turn_hourly_limiter,
    wow_chat.turn_daily_limiter,
    wow_chat.continuation_limiter,
    wow_chat.request_limiter,
    raid_web.raid_page_limiter,
    raid_web.raid_plan_limiter,
    wow_prices.price_refresh_limiter,
    wow_prices.price_refresh_state_limiter,
)

_NOT_FOUND = HTTPException(404)
_CHAT_BODY = json.dumps(
    {"messages": [{"role": "user", "content": [{"type": "text", "text": "where is the warlock trainer"}]}]},
).encode()


@pytest.fixture(autouse=True)
def _fresh_limiters() -> Iterator[None]:
    for limiter in _LIMITERS:
        limiter.reset()
    yield
    for limiter in _LIMITERS:
        limiter.reset()


async def _unless_refused(call: Awaitable[object]) -> None:
    """Run one request whose work fails with a 404/422: only the limiter's 429 gets out."""
    try:
        await call
    except HTTPException as exc:
        if exc.status_code == 429:
            raise


async def _route(request: Request, checks: tuple[Charge, ...], call: Callable[[], Awaitable[object]]) -> None:
    """The route's limit dependencies in order, then its endpoint."""
    for check in checks:
        await check(request)
    await call()


def _with_body(request: Request, body: bytes) -> Request:
    async def receive() -> dict[str, object]:
        return {"type": "http.request", "body": body, "more_body": False}

    return Request(request.scope, receive)


async def _character(request: Request) -> None:
    with patch.object(character_lookup_service, "get_character", AsyncMock(side_effect=_NOT_FOUND)):
        await _unless_refused(_route(
            request, (wow_characters.check_character_limit,), lambda: wow_characters.get_character("Arthas-Menethil", Response()),
        ))


async def _character_render(request: Request) -> None:
    with patch.object(character_lookup_service, "get_character_render", AsyncMock(side_effect=_NOT_FOUND)):
        await _unless_refused(_route(
            request, (wow_characters.check_character_render_limit,), lambda: wow_characters.get_character_render("Arthas-Menethil"),
        ))


async def _character_quests(request: Request) -> None:
    with patch.object(character_lookup_service, "get_completed_quests", AsyncMock(side_effect=_NOT_FOUND)):
        await _unless_refused(_route(
            request,
            (wow_characters.check_character_quests_limit,),
            lambda: wow_characters.get_completed_quests("Arthas-Menethil", Response()),
        ))


async def _guild(request: Request) -> None:
    with patch.object(guild_view_service, "get_guild", AsyncMock(return_value=None)):
        await _unless_refused(_route(request, (wow_guilds.check_guild_limit,), lambda: wow_guilds.get_guild(GUILD_SLUG)))


async def _guild_refresh(request: Request) -> None:
    with patch.object(guild_refresh_service, "claim", AsyncMock(return_value=None)):
        await _unless_refused(_route(
            request,
            (wow_guilds.check_guild_limit, wow_guilds.check_guild_refresh_limit),
            lambda: wow_guilds.refresh_guild(GUILD_SLUG, Response(), None),
        ))


async def _chat_turn(request: Request) -> None:
    with patch.object(chat_service, "run_turn", AsyncMock(side_effect=_NOT_FOUND)):
        await _unless_refused(wow_chat.chat_turn(_with_body(request, _CHAT_BODY)))


async def _price_refresh(request: Request) -> None:
    with (
        patch.object(settings, "wow_price_refresh_enabled", True),
        patch.object(price_refresh_now_service, "claim", AsyncMock(return_value=None)),
    ):
        await _unless_refused(wow_prices.refresh_prices(request, Response()))


async def _price_refresh_state(request: Request) -> None:
    with patch.object(price_refresh_now_service, "state", AsyncMock(side_effect=_NOT_FOUND)):
        await _unless_refused(wow_prices.get_price_refresh_state(request, db=AsyncMock(spec=AsyncSession)))


async def _item_extract(request: Request) -> None:
    await wow_items.check_item_reader_ip_limit(request)


async def _submit(request: Request) -> None:
    await wow_features.check_submit_ip_limits(request)


async def _vote(request: Request) -> None:
    await wow_features.check_vote_ip_limit(request)


async def _raid_page(request: Request) -> None:
    await raid_web.check_raid_page_ip_limit(request)


async def _raid_plan(request: Request) -> None:
    await raid_web.check_raid_plan_ip_limit(request)


# (limiter, the request that charges it first). Daily and continuation limits share
# check_with_retry_after with the hourly ones; the isinstance check below covers them.
_ROUTES = {
    "character": (wow_characters.character_limiter, _character),
    "character_render": (wow_characters.character_render_limiter, _character_render),
    "character_quests": (wow_characters.character_quests_limiter, _character_quests),
    "item_extract": (wow_items.item_extract_limiter, _item_extract),
    "feature_submit": (wow_features.submit_hourly_limiter, _submit),
    "feature_vote": (wow_features.vote_limiter, _vote),
    "guild": (wow_guilds.guild_limiter, _guild),
    "guild_refresh": (wow_guilds.guild_refresh_limiter, _guild_refresh),
    "chat_turn": (wow_chat.turn_hourly_limiter, _chat_turn),
    "raid_page": (raid_web.raid_page_limiter, _raid_page),
    "raid_plan": (raid_web.raid_plan_limiter, _raid_plan),
    "price_refresh": (wow_prices.price_refresh_limiter, _price_refresh),
    "price_refresh_state": (wow_prices.price_refresh_state_limiter, _price_refresh_state),
}


@pytest.mark.parametrize("route", sorted(_ROUTES))
async def test_a_public_limit_is_one_budget_per_ipv6_64(route: str) -> None:
    limiter, charge = _ROUTES[route]
    await assert_one_budget_per_ipv6_64(charge, limiter.max_attempts)


@pytest.mark.parametrize("route", sorted(_ROUTES))
async def test_a_public_limit_is_one_shared_budget_per_ipv6_48(route: str) -> None:
    limiter, charge = _ROUTES[route]
    await assert_one_budget_per_ipv6_48(charge, limiter.wide_max_attempts)


def test_the_sign_in_and_public_limits_also_cap_the_48() -> None:
    assert_client_network_limiters(
        {
            "login_limiter": login_limiter,
            "totp_limiter": totp_limiter,
            "character_limiter": wow_characters.character_limiter,
            "character_render_limiter": wow_characters.character_render_limiter,
            "character_quests_limiter": wow_characters.character_quests_limiter,
            "item_extract_limiter": wow_items.item_extract_limiter,
            "submit_hourly_limiter": wow_features.submit_hourly_limiter,
            "submit_daily_limiter": wow_features.submit_daily_limiter,
            "vote_limiter": wow_features.vote_limiter,
            "guild_limiter": wow_guilds.guild_limiter,
            "guild_refresh_limiter": wow_guilds.guild_refresh_limiter,
            "turn_hourly_limiter": wow_chat.turn_hourly_limiter,
            "turn_daily_limiter": wow_chat.turn_daily_limiter,
            "continuation_limiter": wow_chat.continuation_limiter,
            "request_limiter": wow_chat.request_limiter,
            "raid_page_limiter": raid_web.raid_page_limiter,
            "raid_plan_limiter": raid_web.raid_plan_limiter,
            "price_refresh_limiter": wow_prices.price_refresh_limiter,
            "price_refresh_state_limiter": wow_prices.price_refresh_state_limiter,
            "password_reset_limiter": rate_limit.password_reset_limiter,
            "password_reset_submit_limiter": rate_limit.password_reset_submit_limiter,
            "health_limiter": rate_limit.health_limiter,
            "email_verify_limiter": rate_limit.email_verify_limiter,
            "public_read_limiter": rate_limit.public_read_limiter,
            "public_asset_limiter": rate_limit.public_asset_limiter,
            "interactions_limiter": discord_interactions.interactions_limiter,
        },
    )


@pytest.mark.parametrize("filled", ["network", "wide"])
def test_a_refusal_says_when_to_retry_whichever_budget_refused(filled: str) -> None:
    limiter = ClientNetworkLimiter(max_attempts=1 if filled == "network" else 2, window_seconds=60, wide_max_attempts=2)
    first = client_request(forwarded_for="2001:db8:1:2::1")
    check_with_retry_after(limiter, first)
    refused_from = first if filled == "network" else client_request(forwarded_for="2001:db8:1:3::1")
    if filled == "wide":
        check_with_retry_after(limiter, refused_from)
    with pytest.raises(HTTPException) as refused:
        check_with_retry_after(limiter, refused_from)
    assert refused.value.status_code == 429
    assert refused.value.headers is not None
    assert 1 <= int(refused.value.headers["Retry-After"]) <= 60


def test_two_addresses_in_one_ipv6_64_share_a_key() -> None:
    first = client_network_key(client_request(forwarded_for="2001:db8:1:2::1"))
    second = client_network_key(client_request(forwarded_for="2001:db8:1:2:ffff::9"))
    assert first == second == "2001:db8:1:2::/64"


def test_ipv4_clients_keep_their_own_key() -> None:
    assert client_network_key(client_request(forwarded_for="198.51.100.4")) == "198.51.100.4"
    assert client_network_key(client_request(forwarded_for="198.51.100.5")) == "198.51.100.5"


def test_a_proxied_request_without_forwarding_keys_on_the_socket_peer() -> None:
    assert client_network_key(client_request(client_host="203.0.113.9")) == "203.0.113.9"


@pytest.mark.parametrize("name", ["public_read_limiter", "public_asset_limiter"])
def test_the_big_public_budgets_are_one_budget_per_48_not_per_64(name: str) -> None:
    """At thousands per window, a per-/64 share would let one /48 make a key per request and fill the table."""
    limiter: ClientNetworkLimiter = getattr(rate_limit, name)
    half = limiter.max_attempts // 2
    for _ in range(half):
        limiter.check(client_request(forwarded_for="2001:db8:a:1::1"))
    for _ in range(limiter.max_attempts - half):
        limiter.check(client_request(forwarded_for="2001:db8:a:2::1"))
    with pytest.raises(HTTPException) as refused:
        limiter.check(client_request(forwarded_for="2001:db8:a:3::1"))
    assert refused.value.status_code == 429
    limiter.check(client_request(forwarded_for="2001:db8:b:1::1"))
