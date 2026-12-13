"""``GET /data/wow/item/{id}`` (``static-forever-us``) for many items at once.

The token comes from the same client-credentials call the auction client makes
(``blizzard_http.fetch_client_token``). Blizzard allows 100 requests a second
and 36,000 an hour, so requests are paced under that; a 429 waits as long as
``Retry-After`` says, and a 5xx or dropped connection is tried again a few
times. Anything else (and a limit that doesn't lift) is logged with the HTTP
status and Blizzard's code and stops the run. The credentials are never logged.
"""
from __future__ import annotations

import asyncio
import logging
from collections.abc import Awaitable, Callable, Iterable
from typing import Any

import httpx

from app.core.wow_prices import BLIZZARD_API_BASE, BLIZZARD_LOCALE, BLIZZARD_TIMEOUT_SECONDS
from app.services.wow.blizzard.blizzard_http import (
    USER_AGENT,
    error_from,
    fetch_client_token,
    json_object,
)
from app.services.wow.blizzard.blizzard_token_cache import BlizzardTokenCache
from scripts.wow_talents.blizzard_api import STATIC_NAMESPACE, namespace_build
from scripts.wow_verify.item_answers import ItemAnswers
from scripts.wow_verify.item_lookup_error import ItemLookupError

logger = logging.getLogger(__name__)

#: Requests started a second: under Blizzard's 100, leaving room for the app's own calls.
REQUESTS_PER_SECOND = 40
_CONCURRENCY = 20
_ATTEMPTS = 5
# Seconds before retry n is this times n, when the answer names no Retry-After.
_BACKOFF_SECONDS = 2.0
_MAX_RETRY_AFTER_SECONDS = 120.0
_TOKEN_MAX_BYTES = 1024 * 1024


def _retry_after(response: httpx.Response, attempt: int) -> float:
    try:
        seconds = float(response.headers.get("Retry-After", ""))
    except ValueError:
        return _BACKOFF_SECONDS * attempt
    return min(max(seconds, 0.0), _MAX_RETRY_AFTER_SECONDS)


class ForeverItemApi:
    def __init__(
        self,
        client_id: str,
        client_secret: str,
        *,
        transport: httpx.AsyncBaseTransport | None = None,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    ) -> None:
        if not client_id or not client_secret:
            raise ItemLookupError("BLIZZARD_CLIENT_ID / BLIZZARD_CLIENT_SECRET are not set (backend/.env)")
        self._credentials = (client_id, client_secret)
        self._transport = transport
        # Tests pass a no-op so pacing and retries don't wait.
        self._sleep = sleep
        self._tokens = BlizzardTokenCache()
        self._next_start = 0.0

    async def fetch(self, item_ids: Iterable[int]) -> ItemAnswers:
        ids = sorted(set(item_ids))
        builds: set[str] = set()
        answers: dict[int, dict[str, Any] | None] = {}
        gate = asyncio.Semaphore(_CONCURRENCY)
        async with httpx.AsyncClient(
            transport=self._transport, timeout=BLIZZARD_TIMEOUT_SECONDS, headers={"User-Agent": USER_AGENT},
        ) as http:
            async def one(item_id: int) -> None:
                async with gate:
                    response = await self._get(http, f"{BLIZZARD_API_BASE}/data/wow/item/{item_id}")
                build = namespace_build(f"namespace={response.headers.get('Battlenet-Namespace', '')}-")
                if build:
                    builds.add(build)
                if response.status_code == httpx.codes.NOT_FOUND:
                    answers[item_id] = None
                else:
                    answers[item_id] = json_object(response, ItemLookupError)

            try:
                async with asyncio.TaskGroup() as group:
                    for item_id in ids:
                        group.create_task(one(item_id))
            except* ItemLookupError as failures:
                raise failures.exceptions[0] from None
        if len(builds) != 1:
            raise ItemLookupError(f"expected one static data build in the answers, saw {sorted(builds)}")
        return ItemAnswers(api_build=builds.pop(), items=answers)

    async def _pace(self) -> None:
        now = asyncio.get_running_loop().time()
        start = max(now, self._next_start)
        self._next_start = start + 1 / REQUESTS_PER_SECOND
        if start > now:
            await self._sleep(start - now)

    async def _get(self, http: httpx.AsyncClient, url: str) -> httpx.Response:
        """A 200 or 404 answer; anything else raises after the retries it is worth."""
        for attempt in range(1, _ATTEMPTS + 1):
            token = await self._tokens.get(lambda: fetch_client_token(
                http, self._credentials, error_cls=ItemLookupError, max_bytes=_TOKEN_MAX_BYTES,
            ))
            await self._pace()
            try:
                response = await http.get(
                    url,
                    params={"namespace": STATIC_NAMESPACE, "locale": BLIZZARD_LOCALE},
                    headers={"Authorization": f"Bearer {token}"},
                )
            except httpx.TransportError as exc:
                failure = ItemLookupError(f"request failed: {type(exc).__name__}")
                wait = _BACKOFF_SECONDS * attempt
            else:
                if response.status_code in (httpx.codes.OK, httpx.codes.NOT_FOUND):
                    return response
                failure = error_from(response, ItemLookupError)
                if response.status_code == httpx.codes.TOO_MANY_REQUESTS or response.is_server_error:
                    wait = _retry_after(response, attempt)
                else:
                    break
            logger.warning("blizzard item api: %s attempt %d: %s", url, attempt, failure.summary())
            if attempt < _ATTEMPTS:
                await self._sleep(wait)
        logger.error("blizzard item api: %s failed: %s", url, failure.summary())
        raise failure
