"""``GET /places/nearby`` and ``GET /places/search``: through the backend, signed-in only, daily capped, mapped, faked HTTP."""
from __future__ import annotations

import logging
from collections.abc import AsyncIterator, Callable

import httpx
import pytest
import pytest_asyncio
from food_log_support import SignedIn
from httpx import AsyncClient
from platform_shared.core.rate_limiter import RateLimiter
from platform_shared.repositories import review_account_repo
from platform_shared.repositories.daily_quota_repo import get_daily_usage

from app.models.user.review_account import ReviewAccount
from app.core import rate_limit
from app.core.config import settings
from app.core.food_log_constants import OSM_ATTRIBUTION, OSM_USER_AGENT
from app.core.usage_bucket import UsageBucket
from app.db.session import unit_of_work
from app.main import app
from app.services.food_log import daily_cap_service
from app.services.osm import nominatim_client
from app.services.osm.nominatim_throttle import NominatimThrottle
from app.services.osm.osm_http_client import get_osm_http

_NEARBY = "/places/nearby"
_SEARCH = "/places/search"
_POINT = {"lat": 30.2672, "lng": -97.7431}


class FakeOsm:
    """What OpenStreetMap answers; ``requests`` holds every request the backend made."""

    def __init__(self) -> None:
        self.requests: list[httpx.Request] = []
        self.reply: Callable[[httpx.Request], httpx.Response] = lambda request: httpx.Response(
            200, json={"elements": [{"type": "node", "id": 1, "lat": 30.2673, "lon": -97.7431, "tags": {"name": "Taco Corner"}}]},
        )

    def handle(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if "nominatim" in request.url.host:
            return httpx.Response(
                200, json=[{"osm_type": "way", "osm_id": 5, "lat": "30.1", "lon": "-97.2", "name": "Pho Place", "display_name": "Pho Place, Austin"}],
            )
        return self.reply(request)


@pytest_asyncio.fixture()
async def osm(monkeypatch: pytest.MonkeyPatch) -> AsyncIterator[FakeOsm]:
    fake = FakeOsm()
    client = httpx.AsyncClient(transport=httpx.MockTransport(fake.handle), headers={"User-Agent": OSM_USER_AGENT})
    app.dependency_overrides[get_osm_http] = lambda: client
    # The shared throttle is process-wide; these tests aren't about its spacing.
    monkeypatch.setattr(nominatim_client, "nominatim_throttle", NominatimThrottle(0.0))
    monkeypatch.setattr("app.services.osm.nominatim_client.nominatim_throttle", NominatimThrottle(0.0))
    yield fake
    app.dependency_overrides.pop(get_osm_http, None)
    await client.aclose()


async def test_nearby_returns_our_shape_with_attribution_and_saves_nothing(http: AsyncClient, owner: SignedIn, osm: FakeOsm) -> None:
    response = await http.get(_NEARBY, params=_POINT, headers=owner.headers)

    assert response.status_code == 200
    body = response.json()
    assert body["attribution"] == OSM_ATTRIBUTION
    assert body["items"] == [
        {"provider": "osm", "provider_ref": "node/1", "name": "Taco Corner", "address": None, "cuisine": None, "lat": 30.2673, "lng": -97.7431},
    ]
    assert (await http.get("/places", headers=owner.headers)).json()["items"] == []


async def test_search_returns_our_shape(http: AsyncClient, owner: SignedIn, osm: FakeOsm) -> None:
    response = await http.get(_SEARCH, params={"q": "pho", **_POINT}, headers=owner.headers)

    assert response.status_code == 200
    assert [(row["provider_ref"], row["name"]) for row in response.json()["items"]] == [("way/5", "Pho Place")]
    sent = osm.requests[0]
    assert sent.url.params["q"] == "pho"
    assert sent.headers["user-agent"] == OSM_USER_AGENT


async def test_the_lookups_need_a_signed_in_user_and_never_reach_osm_without_one(http: AsyncClient, osm: FakeOsm) -> None:
    assert (await http.get(_NEARBY, params=_POINT)).status_code == 401
    assert (await http.get(_SEARCH, params={"q": "pho"})).status_code == 401
    assert osm.requests == []


async def test_what_osm_receives_has_no_user_identity(http: AsyncClient, owner: SignedIn, osm: FakeOsm) -> None:
    await http.get(_NEARBY, params={"lat": 30.267234, "lng": -97.743198}, headers=owner.headers)
    await http.get(_SEARCH, params={"q": "pho", "lat": 30.267234, "lng": -97.743198}, headers=owner.headers)

    for request in osm.requests:
        assert not {"authorization", "cookie"} & set(request.headers)
        assert str(owner.user.id) not in str(request.url) + request.content.decode()
        assert owner.user.email not in str(request.url) + request.content.decode()
        assert "30.267234" not in str(request.url) + request.content.decode()
    assert "30.267" in osm.requests[0].content.decode()


async def test_invalid_points_radii_and_queries_are_refused(http: AsyncClient, owner: SignedIn, osm: FakeOsm) -> None:
    for params in ({"lat": 91, "lng": 0}, {"lat": 0, "lng": 181}, {"lat": 1, "lng": 1, "radius": 10}, {"lat": 1, "lng": 1, "radius": 5000}, {"lat": 1}):
        assert (await http.get(_NEARBY, params=params, headers=owner.headers)).status_code == 422, params
    for params in ({"q": "a"}, {"q": "x" * 201}, {}):
        assert (await http.get(_SEARCH, params=params, headers=owner.headers)).status_code == 422, params
    assert osm.requests == []


async def test_the_daily_cap_refuses_the_lookup_after_the_limit_without_calling_osm(
    http: AsyncClient, owner: SignedIn, osm: FakeOsm, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "daily_places_cap", 3)

    statuses = [(await http.get(_NEARBY, params=_POINT, headers=owner.headers)).status_code for _ in range(5)]

    assert statuses == [200, 200, 200, 429, 429]
    assert len(osm.requests) == 3
    async with unit_of_work() as db:
        assert await get_daily_usage(db, bucket=daily_cap_service.bucket_for(owner.user.id, UsageBucket.PLACES)) == 3


async def test_nearby_and_search_share_one_daily_budget(
    http: AsyncClient, owner: SignedIn, osm: FakeOsm, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "daily_places_cap", 2)

    first = await http.get(_NEARBY, params=_POINT, headers=owner.headers)
    second = await http.get(_SEARCH, params={"q": "pho"}, headers=owner.headers)
    third = await http.get(_SEARCH, params={"q": "pho"}, headers=owner.headers)

    assert [first.status_code, second.status_code, third.status_code] == [200, 200, 429]


async def test_the_cap_is_per_user(
    http: AsyncClient, owner: SignedIn, stranger: SignedIn, osm: FakeOsm, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "daily_places_cap", 1)

    assert (await http.get(_NEARBY, params=_POINT, headers=owner.headers)).status_code == 200
    assert (await http.get(_NEARBY, params=_POINT, headers=owner.headers)).status_code == 429
    assert (await http.get(_NEARBY, params=_POINT, headers=stranger.headers)).status_code == 200


async def test_a_review_account_gets_the_lower_cap(
    http: AsyncClient, owner: SignedIn, osm: FakeOsm, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "daily_places_cap", 50)
    monkeypatch.setattr(settings, "review_user_daily_places_cap", 2)
    async with unit_of_work() as db:
        await review_account_repo.mark(db, ReviewAccount, owner.user.id)

    statuses = [(await http.get(_NEARBY, params=_POINT, headers=owner.headers)).status_code for _ in range(3)]

    assert statuses == [200, 200, 429]


@pytest.mark.parametrize(
    ("reply", "expected"),
    [
        (lambda request: (_ for _ in ()).throw(httpx.ReadTimeout("slow", request=request)), 504),
        (lambda request: (_ for _ in ()).throw(httpx.ConnectError("down", request=request)), 502),
        (lambda request: httpx.Response(429), 502),
        (lambda request: httpx.Response(200, text="not json"), 502),
    ],
)
async def test_an_osm_failure_is_a_gateway_error_that_names_no_place_or_coordinate(
    http: AsyncClient, owner: SignedIn, osm: FakeOsm, reply: Callable[[httpx.Request], httpx.Response],
    expected: int, caplog: pytest.LogCaptureFixture,
) -> None:
    caplog.set_level(logging.DEBUG)
    osm.reply = reply

    response = await http.get(_NEARBY, params=_POINT, headers=owner.headers)

    assert response.status_code == expected
    assert "30.26" not in response.text and "97.74" not in response.text
    # The test's own HTTP client logs its request URL; only what the app logged counts.
    logged = "\n".join(record.getMessage() for record in caplog.records if record.name.startswith("app."))
    assert "30.2672" not in logged and "97.7431" not in logged
    assert "osm lookup failed" in logged


async def test_an_empty_osm_answer_is_an_empty_list(http: AsyncClient, owner: SignedIn, osm: FakeOsm) -> None:
    osm.reply = lambda request: httpx.Response(200, json={"elements": []})

    response = await http.get(_NEARBY, params=_POINT, headers=owner.headers)

    assert response.status_code == 200
    assert response.json()["items"] == []


async def test_the_per_user_lookup_burst_limit_returns_429(
    http: AsyncClient, owner: SignedIn, osm: FakeOsm, monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(rate_limit, "lookup_limiter", RateLimiter(max_attempts=2, window_seconds=600))

    statuses = [(await http.get(_NEARBY, params=_POINT, headers=owner.headers)).status_code for _ in range(3)]

    assert statuses == [200, 200, 429]


async def test_a_failed_lookup_gives_the_daily_unit_back(http: AsyncClient, owner: SignedIn, osm: FakeOsm) -> None:
    osm.reply = lambda request: httpx.Response(503)

    failed = await http.get(_NEARBY, params=_POINT, headers=owner.headers)

    assert failed.status_code == 502
    async with unit_of_work() as db:
        used = await get_daily_usage(db, bucket=daily_cap_service.bucket_for(owner.user.id, UsageBucket.PLACES))
    assert used == 0
