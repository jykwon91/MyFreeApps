"""``json_from_allowed_origin``: JSON only, and from a browser only on the app's own origins."""
from __future__ import annotations

from collections.abc import Sequence

import httpx
import pytest
from fastapi import Depends, FastAPI

from platform_shared.core.json_from_allowed_origin import json_from_allowed_origin

_SITE = "https://app.example.org"


def _client(allowed_origins: Sequence[str]) -> httpx.AsyncClient:
    app = FastAPI()

    @app.post("/guarded", status_code=204, dependencies=[Depends(json_from_allowed_origin(allowed_origins))])
    async def guarded() -> None:
        return None

    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")


async def _status(allowed_origins: Sequence[str], headers: dict[str, str]) -> int:
    async with _client(allowed_origins) as client:
        return (await client.post("/guarded", content=b"{}", headers=headers)).status_code


@pytest.mark.anyio
@pytest.mark.parametrize(
    "content_type",
    ["application/json", "application/json; charset=utf-8", "APPLICATION/JSON", "application/problem+json"],
)
async def test_a_body_fastapi_reads_as_json_passes(content_type: str) -> None:
    assert await _status([_SITE], {"Content-Type": content_type}) == 204


@pytest.mark.anyio
@pytest.mark.parametrize("content_type", ["", "text/plain", "application/x-www-form-urlencoded", "text/json"])
async def test_any_other_body_is_refused(content_type: str) -> None:
    headers = {"Content-Type": content_type} if content_type else {}
    assert await _status([_SITE], headers) == 415


@pytest.mark.anyio
async def test_the_content_type_is_checked_before_the_origin() -> None:
    """A foreign page's simple request gets the same 415 whatever its origin."""
    assert await _status([_SITE], {"Content-Type": "text/plain", "Origin": "https://elsewhere.example"}) == 415


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("origin", "expected"),
    [
        (_SITE, 204),
        ("https://elsewhere.example", 403),
        (f"{_SITE}:8443", 403),
        ("https://app.example.org.evil.example", 403),
        ("null", 403),
        ("", 403),
    ],
)
async def test_only_a_listed_origin_passes(origin: str, expected: int) -> None:
    assert await _status([_SITE], {"Content-Type": "application/json", "Origin": origin}) == expected


@pytest.mark.anyio
async def test_no_origin_passes() -> None:
    """A phone's fetch and a server send none."""
    assert await _status([_SITE], {"Content-Type": "application/json"}) == 204


@pytest.mark.anyio
async def test_an_empty_list_refuses_every_browser() -> None:
    assert await _status([], {"Content-Type": "application/json", "Origin": _SITE}) == 403


@pytest.mark.anyio
async def test_a_star_allows_every_origin_as_cors_middleware_reads_it() -> None:
    assert await _status(["*"], {"Content-Type": "application/json", "Origin": "https://elsewhere.example"}) == 204


@pytest.mark.parametrize(
    "entry",
    ["https://app.example.org/", "https://App.example.org", "https://app.example.org:443", "app.example.org"],
)
def test_an_origin_a_browser_would_never_send_fails_at_build_time(entry: str) -> None:
    """A trailing slash or capital would refuse every report from the app's own website, silently."""
    with pytest.raises(ValueError) as raised:
        json_from_allowed_origin(["https://other.example.org", entry])

    assert repr(entry) in str(raised.value)
    assert "'https://other.example.org'" not in str(raised.value)


def test_bare_origins_and_a_star_build() -> None:
    json_from_allowed_origin([_SITE, "http://localhost:5173", "*"])
