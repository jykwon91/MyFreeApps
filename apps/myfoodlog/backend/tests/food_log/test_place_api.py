"""Places: create (idempotent, deduplicated), read, list, edit, delete, and every user's isolation."""
from __future__ import annotations

import uuid

import pytest
from food_log_support import SignedIn, make_place, make_visit, osm_place_body, place_body
from httpx import AsyncClient
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.db.session import unit_of_work


async def test_a_place_is_created_and_read_back(http: AsyncClient, owner: SignedIn) -> None:
    created = await http.post("/places", json=place_body(name="Taco Corner"), headers=owner.headers)
    assert created.status_code == 201
    body = created.json()
    assert body["name"] == "Taco Corner"
    assert body["provider"] == "manual"
    assert body["provider_ref"] is None
    assert body["list_state"] is None
    assert body["never_nudge"] is False

    fetched = await http.get(f"/places/{body['id']}", headers=owner.headers)
    assert fetched.status_code == 200
    assert fetched.json() == body


async def test_an_offline_retry_of_the_same_client_id_is_one_place(http: AsyncClient, owner: SignedIn) -> None:
    payload = place_body(name="First Name")
    first = await http.post("/places", json=payload, headers=owner.headers)
    replay = await http.post("/places", json={**payload, "name": "Changed Name"}, headers=owner.headers)

    assert first.status_code == 201
    assert replay.status_code == 200
    assert replay.json()["id"] == first.json()["id"]
    assert replay.json()["name"] == "First Name"
    listed = await http.get("/places", headers=owner.headers)
    assert len(listed.json()["items"]) == 1


async def test_dedup_matrix_same_entity_same_source_is_one_place(http: AsyncClient, owner: SignedIn) -> None:
    """Same OpenStreetMap element sent under two client ids (two phones, or a re-found place): one row."""
    first = await http.post("/places", json=osm_place_body("node/7"), headers=owner.headers)
    second = await http.post("/places", json=osm_place_body("node/7"), headers=owner.headers)

    assert first.status_code == 201
    assert second.status_code == 200
    assert second.json()["id"] == first.json()["id"]


async def test_dedup_matrix_same_entity_different_source_is_two_places(http: AsyncClient, owner: SignedIn) -> None:
    """A typed-in place and the OpenStreetMap place of the same restaurant are different rows: no ref to match on."""
    manual = await http.post("/places", json=place_body(name="Same Diner"), headers=owner.headers)
    osm = await http.post("/places", json=osm_place_body("node/8", name="Same Diner"), headers=owner.headers)

    assert manual.status_code == 201
    assert osm.status_code == 201
    assert manual.json()["id"] != osm.json()["id"]


async def test_dedup_matrix_different_entities_sharing_a_ref_number_are_two_places(http: AsyncClient, owner: SignedIn) -> None:
    """``node/9`` and ``way/9`` share the number, not the element."""
    node = await http.post("/places", json=osm_place_body("node/9"), headers=owner.headers)
    way = await http.post("/places", json=osm_place_body("way/9"), headers=owner.headers)

    assert node.status_code == 201
    assert way.status_code == 201


async def test_dedup_matrix_two_manual_places_with_one_name_are_two_places(http: AsyncClient, owner: SignedIn) -> None:
    first = await http.post("/places", json=place_body(name="Joe's"), headers=owner.headers)
    second = await http.post("/places", json=place_body(name="Joe's"), headers=owner.headers)

    assert first.status_code == 201
    assert second.status_code == 201
    assert first.json()["id"] != second.json()["id"]


async def test_dedup_matrix_two_users_may_hold_the_same_element_and_client_id(
    http: AsyncClient, owner: SignedIn, stranger: SignedIn,
) -> None:
    payload = osm_place_body("node/10")
    mine = await http.post("/places", json=payload, headers=owner.headers)
    theirs = await http.post("/places", json=payload, headers=stranger.headers)

    assert mine.status_code == 201
    assert theirs.status_code == 201
    assert mine.json()["id"] != theirs.json()["id"]


async def test_a_place_is_refused_when_its_provider_and_ref_disagree(http: AsyncClient, owner: SignedIn) -> None:
    manual_with_ref = await http.post("/places", json=place_body(provider_ref="node/1"), headers=owner.headers)
    osm_without_ref = await http.post("/places", json=place_body(provider="osm"), headers=owner.headers)

    assert manual_with_ref.status_code == 422
    assert osm_without_ref.status_code == 422


async def test_a_place_is_refused_for_bad_coordinates_names_and_unknown_fields(http: AsyncClient, owner: SignedIn) -> None:
    for bad in (
        place_body(lat=91),
        place_body(lng=-181),
        place_body(name=""),
        place_body(name="Line\x00Break"),
        place_body(name="x" * 201),
        place_body(device_lat=1.0),
    ):
        assert (await http.post("/places", json=bad, headers=owner.headers)).status_code == 422, bad


async def test_every_route_needs_a_signed_in_user(http: AsyncClient) -> None:
    assert (await http.post("/places", json=place_body())).status_code == 401
    assert (await http.get("/places")).status_code == 401
    assert (await http.get(f"/places/{uuid.uuid4()}")).status_code == 401
    assert (await http.get("/places/nearby", params={"lat": 1, "lng": 1})).status_code == 401
    assert (await http.get("/places/search", params={"q": "taco"})).status_code == 401


async def test_another_users_place_is_a_404_for_every_route(
    http: AsyncClient, owner: SignedIn, stranger: SignedIn,
) -> None:
    mine = await make_place(http, owner)
    theirs = await make_place(http, stranger)
    path = f"/places/{theirs['id']}"

    assert (await http.get(path, headers=owner.headers)).status_code == 404
    assert (await http.patch(path, json={"name": "Hijacked"}, headers=owner.headers)).status_code == 404
    assert (await http.delete(path, headers=owner.headers)).status_code == 404
    merge_away = await http.post(f"{path}/merge", json={"into_place_id": mine["id"]}, headers=owner.headers)
    merge_into = await http.post(f"/places/{mine['id']}/merge", json={"into_place_id": theirs["id"]}, headers=owner.headers)
    assert merge_away.status_code == 404
    assert merge_into.status_code == 404
    still_there = await http.get(path, headers=stranger.headers)
    assert still_there.json()["name"] == theirs["name"]


async def test_the_list_holds_only_the_users_own_places_newest_first_in_pages(http: AsyncClient, owner: SignedIn, stranger: SignedIn) -> None:
    names = [f"Place {n}" for n in range(5)]
    for name in names:
        await make_place(http, owner, name=name)
    await make_place(http, stranger, name="Not mine")

    first = (await http.get("/places", params={"limit": 2}, headers=owner.headers)).json()
    second = (await http.get("/places", params={"limit": 2, "cursor": first["next_cursor"]}, headers=owner.headers)).json()
    third = (await http.get("/places", params={"limit": 2, "cursor": second["next_cursor"]}, headers=owner.headers)).json()

    seen = [row["name"] for page in (first, second, third) for row in page["items"]]
    assert seen == list(reversed(names))
    assert first["has_more"] is True
    assert third["has_more"] is False
    assert third["next_cursor"] is None


async def test_a_cursor_we_did_not_issue_is_a_400(http: AsyncClient, owner: SignedIn) -> None:
    response = await http.get("/places", params={"cursor": "not-a-cursor"}, headers=owner.headers)
    assert response.status_code == 400


async def test_the_go_back_and_skip_lists_filter_by_state(http: AsyncClient, owner: SignedIn) -> None:
    go_back = await make_place(http, owner, name="Go Back Cafe")
    skipped = await make_place(http, owner, name="Skip Grill")
    await make_place(http, owner, name="Unlisted")
    await http.patch(f"/places/{go_back['id']}", json={"list_state": "go_back"}, headers=owner.headers)
    await http.patch(f"/places/{skipped['id']}", json={"list_state": "skip"}, headers=owner.headers)

    back = await http.get("/places", params={"list_state": "go_back"}, headers=owner.headers)
    skip = await http.get("/places", params={"list_state": "skip"}, headers=owner.headers)

    assert [row["name"] for row in back.json()["items"]] == ["Go Back Cafe"]
    assert [row["name"] for row in skip.json()["items"]] == ["Skip Grill"]


async def test_a_place_is_edited_and_taken_off_the_list_with_null(http: AsyncClient, owner: SignedIn) -> None:
    place = await make_place(http, owner)
    path = f"/places/{place['id']}"

    edited = await http.patch(path, json={"name": "Renamed", "list_state": "go_back", "never_nudge": True}, headers=owner.headers)
    cleared = await http.patch(path, json={"list_state": None}, headers=owner.headers)

    assert edited.status_code == 200
    assert edited.json()["name"] == "Renamed"
    assert edited.json()["list_state"] == "go_back"
    assert edited.json()["never_nudge"] is True
    assert cleared.json()["list_state"] is None
    assert cleared.json()["name"] == "Renamed"
    assert (await http.patch(path, json={"lat": 1.0}, headers=owner.headers)).status_code == 422


async def test_deleting_a_place_removes_its_visits(http: AsyncClient, owner: SignedIn) -> None:
    place = await make_place(http, owner)
    visit = await make_visit(http, owner, place["id"])

    assert (await http.delete(f"/places/{place['id']}", headers=owner.headers)).status_code == 204

    assert (await http.get(f"/places/{place['id']}", headers=owner.headers)).status_code == 404
    assert (await http.get(f"/visits/{visit['id']}", headers=owner.headers)).status_code == 404


async def test_a_manual_places_coordinates_are_rounded_to_about_eleven_metres_and_an_osm_places_are_kept(
    http: AsyncClient, owner: SignedIn,
) -> None:
    manual = await http.post("/places", json=place_body(lat=30.267249999, lng=-97.743149999), headers=owner.headers)
    osm = await http.post("/places", json=osm_place_body("node/55", lat=30.267249999, lng=-97.743149999), headers=owner.headers)

    assert (manual.json()["lat"], manual.json()["lng"]) == (30.2672, -97.7431)
    assert (osm.json()["lat"], osm.json()["lng"]) == (30.267249999, -97.743149999)
    assert (await http.get(f"/places/{manual.json()['id']}", headers=owner.headers)).json()["lat"] == 30.2672


async def test_a_typed_in_place_may_have_no_position_and_is_read_back_without_one(http: AsyncClient, owner: SignedIn) -> None:
    created = await http.post("/places", json=place_body(lat=None, lng=None), headers=owner.headers)
    omitted = await http.post("/places", json={k: v for k, v in place_body().items() if k not in ("lat", "lng")}, headers=owner.headers)

    assert created.status_code == 201
    assert (created.json()["lat"], created.json()["lng"]) == (None, None)
    assert omitted.status_code == 201
    fetched = await http.get(f"/places/{created.json()['id']}", headers=owner.headers)
    assert (fetched.json()["lat"], fetched.json()["lng"]) == (None, None)
    listed = (await http.get("/places", headers=owner.headers)).json()["items"]
    assert all(row["lat"] is None for row in listed)


async def test_a_position_is_both_numbers_and_an_osm_place_always_has_one(http: AsyncClient, owner: SignedIn) -> None:
    for bad in (
        place_body(lng=None),
        place_body(lat=None),
        osm_place_body("node/70", lat=None, lng=None),
    ):
        assert (await http.post("/places", json=bad, headers=owner.headers)).status_code == 422, bad


async def test_the_database_refuses_half_a_position_and_an_osm_place_without_one(owner: SignedIn) -> None:
    insert = text(
        "INSERT INTO place (user_id, client_id, provider, provider_ref, name, lat, lng) "
        "VALUES (:u, :c, :p, :r, 'Raw', :lat, :lng)"
    )
    for params in (
        {"p": "manual", "r": None, "lat": 1.0, "lng": None},
        {"p": "osm", "r": "node/71", "lat": None, "lng": None},
    ):
        with pytest.raises(IntegrityError):
            async with unit_of_work() as db:
                await db.execute(insert, {"u": owner.user.id, "c": uuid.uuid4(), **params})
    async with unit_of_work() as db:
        await db.execute(insert, {"u": owner.user.id, "c": uuid.uuid4(), "p": "manual", "r": None, "lat": None, "lng": None})
