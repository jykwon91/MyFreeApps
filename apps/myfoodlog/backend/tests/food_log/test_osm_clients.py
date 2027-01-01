"""The OpenStreetMap clients against a fake HTTP transport: mapping, empty results, timeouts, throttle, privacy."""
from __future__ import annotations

import json
import logging
from collections.abc import Callable

import httpx
import pytest
from platform_shared.core.http_client_logging import HTTP_CLIENT_LOGGER_NAMES, quiet_http_client_loggers

from app.core.food_log_constants import (
    API_UVICORN_WORKERS,
    MAX_LOOKUP_RESULTS,
    NOMINATIM_MIN_INTERVAL_SECONDS,
    OSM_USER_AGENT,
    ROUNDING_MARGIN_METERS,
)
from app.services.osm import nominatim_client, overpass_client
from app.services.osm.nominatim_throttle import NominatimThrottle
from app.services.osm.osm_lookup_error import OsmLookupError

_SECRET_NAME = "Zanzibar Private Supper Club"


def _http(handler: Callable[[httpx.Request], httpx.Response]) -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=httpx.MockTransport(handler), headers={"User-Agent": OSM_USER_AGENT})


def _overpass_reply(*elements: dict) -> Callable[[httpx.Request], httpx.Response]:
    return lambda request: httpx.Response(200, json={"elements": list(elements)})


def _node(osm_id: int, name: str | None, lat: float, lon: float, **tags: str) -> dict:
    return {"type": "node", "id": osm_id, "lat": lat, "lon": lon, "tags": {**({"name": name} if name else {}), **tags}}


async def test_overpass_results_are_mapped_to_our_place_shape_nearest_first() -> None:
    far = _node(2, "Far Cafe", 30.2700, -97.7431, cuisine="coffee_shop")
    near = {
        "type": "way", "id": 3, "center": {"lat": 30.26725, "lon": -97.74305},
        "tags": {"name": "Near Taqueria", "cuisine": "mexican;tex-mex", "addr:housenumber": "5", "addr:street": "Main St", "addr:city": "Austin"},
    }
    async with _http(_overpass_reply(far, near)) as http:
        found = await overpass_client.nearby(http, 30.2672, -97.7431, 500)

    assert [place.name for place in found] == ["Near Taqueria", "Far Cafe"]
    first = found[0]
    assert first.provider == "osm"
    assert first.provider_ref == "way/3"
    assert first.cuisine == "mexican, tex-mex"
    assert first.address == "5 Main St, Austin"
    assert (first.lat, first.lng) == (30.26725, -97.74305)
    assert found[1].cuisine == "coffee shop"


async def test_elements_without_a_name_or_a_position_are_dropped() -> None:
    elements = [
        _node(1, None, 30.0, -97.0),
        {"type": "node", "id": 2, "tags": {"name": "No Position"}},
        {"type": "node", "id": 3, "lat": 95.0, "lon": 0.0, "tags": {"name": "Off The Map"}},
        {"type": "bogus", "id": 4, "lat": 1.0, "lon": 1.0, "tags": {"name": "Odd Type"}},
        {"id": 5, "lat": 1.0, "lon": 1.0, "tags": {"name": "No Type"}},
        _node(6, "Kept", 30.0, -97.0),
    ]
    async with _http(_overpass_reply(*elements)) as http:
        found = await overpass_client.nearby(http, 30.0, -97.0, 150)

    assert [place.name for place in found] == ["Kept"]


async def test_an_empty_result_is_an_empty_list_not_an_error() -> None:
    async with _http(_overpass_reply()) as http:
        assert await overpass_client.nearby(http, 30.0, -97.0, 150) == []


async def test_results_are_capped() -> None:
    many = [_node(n, f"Place {n}", 30.0 + n / 100_000, -97.0) for n in range(MAX_LOOKUP_RESULTS * 2)]
    async with _http(_overpass_reply(*many)) as http:
        assert len(await overpass_client.nearby(http, 30.0, -97.0, 150)) == MAX_LOOKUP_RESULTS


async def test_the_request_carries_only_the_rounded_point_and_no_identity() -> None:
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json={"elements": []})

    async with _http(handler) as http:
        await overpass_client.nearby(http, 30.267234567, -97.743198765, 150)

    request = seen[0]
    body = request.content.decode()
    assert "30.267" in body and "-97.743" in body
    assert "30.2672" not in body and "97.7431" not in body
    assert request.headers["user-agent"] == OSM_USER_AGENT
    assert not {"authorization", "cookie", "x-user-id"} & set(request.headers)
    assert "@" not in OSM_USER_AGENT


@pytest.mark.parametrize(
    ("handler", "code"),
    [
        (lambda request: (_ for _ in ()).throw(httpx.ReadTimeout("slow", request=request)), "timeout"),
        (lambda request: (_ for _ in ()).throw(httpx.ConnectError("down", request=request)), "network"),
        (lambda request: httpx.Response(429), "http_429"),
        (lambda request: httpx.Response(504, text="gateway"), "http_504"),
        (lambda request: httpx.Response(200, text="<html>not json</html>"), "bad_payload"),
        (lambda request: httpx.Response(200, json={"remark": "no elements key"}), "bad_payload"),
        (lambda request: httpx.Response(200, json={"elements": "nope"}), "bad_payload"),
    ],
)
async def test_overpass_failures_are_raised_by_code_and_logged_without_coordinates_or_names(
    handler: Callable[[httpx.Request], httpx.Response], code: str, caplog: pytest.LogCaptureFixture,
) -> None:
    caplog.set_level(logging.DEBUG)
    async with _http(handler) as http:
        with pytest.raises(OsmLookupError) as raised:
            await overpass_client.nearby(http, 30.2672, -97.7431, 150)

    assert raised.value.code == code
    logged = "\n".join(record.getMessage() for record in caplog.records)
    assert f"code={code}" in logged
    for leaked in ("30.267", "97.743", "30.2672"):
        assert leaked not in logged


def _nominatim_row(osm_id: int, name: str | None, **extra: object) -> dict:
    row = {
        "osm_type": "node", "osm_id": osm_id, "lat": "30.2672", "lon": "-97.7431",
        "display_name": f"{name or 'Unnamed'}, 5 Main St, Austin, Texas, United States",
        "extratags": {"cuisine": "pizza"},
    }
    if name:
        row["name"] = name
    row.update(extra)
    return row


async def test_nominatim_results_are_mapped_to_our_place_shape() -> None:
    reply = [_nominatim_row(11, "Slice House"), _nominatim_row(12, None), {"osm_type": "node", "osm_id": 13}, "garbage"]
    async with _http(lambda request: httpx.Response(200, json=reply)) as http:
        found = await nominatim_client.search(http, "slice", 30.2672, -97.7431, NominatimThrottle())

    assert [place.provider_ref for place in found] == ["node/11", "node/12"]
    assert found[0].name == "Slice House"
    assert found[0].cuisine == "pizza"
    assert found[0].address.startswith("Slice House, 5 Main St")
    assert found[1].name == "Unnamed"
    assert (found[0].lat, found[0].lng) == (30.2672, -97.7431)


async def test_nominatim_sends_the_query_a_rounded_bias_and_nothing_identifying() -> None:
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json=[])

    async with _http(handler) as http:
        found = await nominatim_client.search(http, "pad thai", 30.267234, -97.743198, NominatimThrottle())

    assert found == []
    request = seen[0]
    assert request.url.params["q"] == "pad thai"
    assert request.url.params["format"] == "jsonv2"
    assert "30.267234" not in str(request.url) and "97.743198" not in str(request.url)
    assert request.headers["user-agent"] == OSM_USER_AGENT
    assert not {"authorization", "cookie"} & set(request.headers)


async def test_nominatim_without_a_point_sends_no_bias() -> None:
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json=[])

    async with _http(handler) as http:
        await nominatim_client.search(http, "pad thai", None, None, NominatimThrottle())

    assert "viewbox" not in seen[0].url.params


async def test_nominatim_failures_never_log_the_query_or_names(caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.DEBUG)

    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("slow", request=request)

    async with _http(handler) as http:
        with pytest.raises(OsmLookupError) as raised:
            await nominatim_client.search(http, _SECRET_NAME, 30.2672, -97.7431, NominatimThrottle())

    assert raised.value.code == "timeout"
    logged = "\n".join(record.getMessage() for record in caplog.records)
    assert "Zanzibar" not in logged
    assert "30.267" not in logged


@pytest.mark.parametrize(
    ("reply", "code"),
    [(httpx.Response(503), "http_503"), (httpx.Response(200, text="oops"), "bad_payload"), (httpx.Response(200, json={"a": 1}), "bad_payload")],
)
async def test_nominatim_http_and_payload_failures(reply: httpx.Response, code: str) -> None:
    async with _http(lambda request: reply) as http:
        with pytest.raises(OsmLookupError) as raised:
            await nominatim_client.search(http, "taco", None, None, NominatimThrottle())

    assert raised.value.code == code


async def test_the_throttle_spaces_requests_one_second_apart() -> None:
    now = [100.0]
    slept: list[float] = []

    async def fake_sleep(seconds: float) -> None:
        slept.append(seconds)
        now[0] += seconds

    throttle = NominatimThrottle(1.0, clock=lambda: now[0], sleep=fake_sleep)

    await throttle.wait_turn()
    assert slept == []
    now[0] += 0.25
    await throttle.wait_turn()
    assert slept == [pytest.approx(0.75)]
    now[0] += 5
    await throttle.wait_turn()
    assert slept == [pytest.approx(0.75)]


async def test_every_nominatim_search_waits_its_turn() -> None:
    turns: list[str] = []

    class Counting(NominatimThrottle):
        async def wait_turn(self) -> None:
            turns.append("wait")

    async with _http(lambda request: httpx.Response(200, json=[])) as http:
        await nominatim_client.search(http, "a b", None, None, Counting())
        await nominatim_client.search(http, "c d", None, None, Counting())

    assert turns == ["wait", "wait"]


def test_the_overpass_query_asks_only_for_named_eating_places() -> None:
    query = overpass_client.build_query(30.267, -97.743, 150)
    assert "around:150,30.267,-97.743" in query
    assert '["name"]' in query
    assert "restaurant" in query
    assert json.dumps(query)


@pytest.fixture()
def _http_loggers_as_booted() -> None:
    """``init_sentry`` quiets the HTTP client loggers at boot; do the same here, and put the levels back."""
    before = {name: logging.getLogger(name).level for name in HTTP_CLIENT_LOGGER_NAMES}
    quiet_http_client_loggers()
    yield
    for name, level in before.items():
        logging.getLogger(name).setLevel(level)


@pytest.mark.usefixtures("_http_loggers_as_booted")
async def test_httpx_request_logging_never_carries_the_query_or_the_point(caplog: pytest.LogCaptureFixture) -> None:
    caplog.set_level(logging.DEBUG)

    async with _http(lambda request: httpx.Response(200, json=[])) as http:
        await nominatim_client.search(http, _SECRET_NAME, 30.2672, -97.7431, NominatimThrottle())
        await http.post(overpass_client.OVERPASS_URL, data={"data": "around:150,30.267,-97.743"})

    logged = "\n".join(record.getMessage() for record in caplog.records)
    assert "Zanzibar" not in logged
    assert "30.26" not in logged
    assert "97.74" not in logged


async def test_the_search_is_widened_by_the_rounding_error_and_cut_back_to_the_true_radius() -> None:
    seen: list[httpx.Request] = []
    # The true point rounds to 30.267: the rounded point is about 44 m south of it.
    true_lat, true_lng = 30.2674, -97.7431
    inside_true_radius = _node(1, "Inside", 30.2682, true_lng)
    outside_true_radius = _node(2, "Outside", 30.2688, true_lng)

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json={"elements": [outside_true_radius, inside_true_radius]})

    async with _http(handler) as http:
        found = await overpass_client.nearby(http, true_lat, true_lng, 100)

    assert f"around:{100 + ROUNDING_MARGIN_METERS},30.267,-97.743" in seen[0].content.decode().replace("%2C", ",").replace("%3A", ":")
    assert [place.name for place in found] == ["Inside"]


def test_the_nominatim_interval_keeps_the_whole_app_to_one_request_per_second() -> None:
    assert NOMINATIM_MIN_INTERVAL_SECONDS == 1.0 * API_UVICORN_WORKERS
    assert NominatimThrottle()._interval == NOMINATIM_MIN_INTERVAL_SECONDS
