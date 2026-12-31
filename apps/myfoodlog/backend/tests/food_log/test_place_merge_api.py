"""Merging two places, and the delayed offline writes a merge must still resolve."""
from __future__ import annotations

import uuid

import pytest
from food_log_support import SignedIn, make_dish, make_place, make_visit, osm_place_body, place_body, visit_body
from httpx import AsyncClient
from sqlalchemy import text

from app.db.session import unit_of_work
from app.repositories.food_log import place_merge_repository


async def _merge(http: AsyncClient, who: SignedIn, source: dict, target: dict):
    return await http.post(f"/places/{source['id']}/merge", json={"into_place_id": target["id"]}, headers=who.headers)


async def test_merging_moves_the_visits_and_removes_the_merged_place(http: AsyncClient, owner: SignedIn) -> None:
    source = await make_place(http, owner, name="Joe's Pizza")
    target = await make_place(http, owner, name="Joes Pizza")
    visit = await make_visit(http, owner, source["id"])
    dish = await make_dish(http, owner, visit["id"])

    merged = await _merge(http, owner, source, target)

    assert merged.status_code == 200
    assert merged.json()["id"] == target["id"]
    moved = await http.get(f"/visits/{visit['id']}", headers=owner.headers)
    assert moved.json()["place_id"] == target["id"]
    assert (await http.get(f"/dishes?visit_id={visit['id']}", headers=owner.headers)).json()[0]["id"] == dish["id"]
    listed = await http.get("/places", headers=owner.headers)
    assert [row["id"] for row in listed.json()["items"]] == [target["id"]]


async def test_a_delayed_visit_for_the_merged_place_lands_on_the_survivor(http: AsyncClient, owner: SignedIn) -> None:
    source = await make_place(http, owner, name="Old")
    target = await make_place(http, owner, name="New")
    await _merge(http, owner, source, target)

    delayed = await http.post("/visits", json=visit_body(source["id"]), headers=owner.headers)

    assert delayed.status_code == 201
    assert delayed.json()["place_id"] == target["id"]


async def test_a_delayed_place_create_for_the_merged_place_returns_the_survivor(http: AsyncClient, owner: SignedIn) -> None:
    source = await make_place(http, owner, name="Old")
    target = await make_place(http, owner, name="New")
    await _merge(http, owner, source, target)

    replay = await http.post("/places", json=place_body(client_id=source["client_id"], name="Old"), headers=owner.headers)

    assert replay.status_code == 200
    assert replay.json()["id"] == target["id"]
    assert len((await http.get("/places", headers=owner.headers)).json()["items"]) == 1


async def test_a_chain_of_merges_resolves_to_the_last_survivor(http: AsyncClient, owner: SignedIn) -> None:
    first = await make_place(http, owner, name="A")
    second = await make_place(http, owner, name="B")
    third = await make_place(http, owner, name="C")
    await _merge(http, owner, first, second)
    await _merge(http, owner, second, third)

    delayed = await http.post("/visits", json=visit_body(first["id"]), headers=owner.headers)
    replay = await http.post("/places", json=place_body(client_id=first["client_id"]), headers=owner.headers)

    assert delayed.json()["place_id"] == third["id"]
    assert replay.json()["id"] == third["id"]


async def test_the_survivor_keeps_its_list_state_or_takes_the_merged_ones(http: AsyncClient, owner: SignedIn) -> None:
    source = await make_place(http, owner, name="Listed")
    plain = await make_place(http, owner, name="Plain")
    kept = await make_place(http, owner, name="Kept")
    await http.patch(f"/places/{source['id']}", json={"list_state": "go_back", "never_nudge": True}, headers=owner.headers)
    await http.patch(f"/places/{kept['id']}", json={"list_state": "skip"}, headers=owner.headers)
    other = await make_place(http, owner, name="Other")
    await http.patch(f"/places/{other['id']}", json={"list_state": "go_back"}, headers=owner.headers)

    took = await _merge(http, owner, source, plain)
    kept_own = await _merge(http, owner, other, kept)

    assert took.json()["list_state"] == "go_back"
    assert took.json()["never_nudge"] is True
    assert kept_own.json()["list_state"] == "skip"


async def test_a_place_cannot_merge_into_itself_or_into_a_missing_place(http: AsyncClient, owner: SignedIn) -> None:
    place = await make_place(http, owner)

    same = await _merge(http, owner, place, place)
    missing = await http.post(f"/places/{place['id']}/merge", json={"into_place_id": str(uuid.uuid4())}, headers=owner.headers)

    assert same.status_code == 422
    assert missing.status_code == 404
    assert (await http.get(f"/places/{place['id']}", headers=owner.headers)).status_code == 200


async def test_a_merge_record_does_not_leak_to_another_user(
    http: AsyncClient, owner: SignedIn, stranger: SignedIn,
) -> None:
    source = await make_place(http, owner, name="Old")
    target = await make_place(http, owner, name="New")
    await _merge(http, owner, source, target)

    visit_for_stranger = await http.post("/visits", json=visit_body(source["id"]), headers=stranger.headers)
    place_for_stranger = await http.post("/places", json=place_body(client_id=source["client_id"]), headers=stranger.headers)

    assert visit_for_stranger.status_code == 404
    assert place_for_stranger.status_code == 201
    assert place_for_stranger.json()["id"] != target["id"]


async def test_a_delayed_delete_or_edit_of_the_merged_place_does_not_touch_the_survivor(http: AsyncClient, owner: SignedIn) -> None:
    source = await make_place(http, owner, name="Old")
    target = await make_place(http, owner, name="New")
    visit = await make_visit(http, owner, target["id"])
    await _merge(http, owner, source, target)

    deleted = await http.delete(f"/places/{source['id']}", headers=owner.headers)
    edited = await http.patch(f"/places/{source['id']}", json={"name": "Renamed"}, headers=owner.headers)

    assert deleted.status_code == 404
    assert edited.status_code == 404
    survivor = await http.get(f"/places/{target['id']}", headers=owner.headers)
    assert survivor.json()["name"] == "New"
    assert (await http.get(f"/visits/{visit['id']}", headers=owner.headers)).status_code == 200


async def test_the_merged_away_osm_place_does_not_come_back_under_a_new_client_id(http: AsyncClient, owner: SignedIn) -> None:
    source = (await http.post("/places", json=osm_place_body("node/9", name="Pizzeria"), headers=owner.headers)).json()
    target = await make_place(http, owner, name="Pizza Place")
    await _merge(http, owner, source, target)

    another_phone = await http.post("/places", json=osm_place_body("node/9", name="Pizzeria"), headers=owner.headers)

    assert another_phone.status_code == 200
    assert another_phone.json()["id"] == target["id"]
    assert len((await http.get("/places", headers=owner.headers)).json()["items"]) == 1


async def test_deleting_the_survivor_also_refuses_the_creates_of_the_places_merged_into_it(http: AsyncClient, owner: SignedIn) -> None:
    source = await make_place(http, owner, name="Old")
    target = await make_place(http, owner, name="New")
    await _merge(http, owner, source, target)
    await http.delete(f"/places/{target['id']}", headers=owner.headers)

    replay = await http.post("/places", json=place_body(client_id=source["client_id"], name="Old"), headers=owner.headers)

    assert replay.status_code == 410
    assert replay.json()["detail"]["code"] == "record_deleted"


async def test_a_merge_that_commits_between_the_first_look_and_the_insert_does_not_leave_a_duplicate(
    http: AsyncClient, owner: SignedIn, monkeypatch: pytest.MonkeyPatch,
) -> None:
    source = (await http.post("/places", json=osm_place_body("node/31", name="Cafe"), headers=owner.headers)).json()
    target = await make_place(http, owner, name="Cafe Two")
    real_find = place_merge_repository.find_by_provider_ref
    calls = 0

    async def merge_lands_after_the_first_look(db, user_id, provider, ref):
        nonlocal calls
        calls += 1
        found = await real_find(db, user_id, provider, ref)
        if calls == 1:
            await _merge(http, owner, source, target)
        return found

    monkeypatch.setattr(place_merge_repository, "find_by_provider_ref", merge_lands_after_the_first_look)

    replay = await http.post("/places", json=osm_place_body("node/31", name="Cafe"), headers=owner.headers)

    assert replay.status_code == 200
    assert replay.json()["id"] == target["id"]
    assert [row["id"] for row in (await http.get("/places", headers=owner.headers)).json()["items"]] == [target["id"]]


async def test_merging_a_second_place_with_an_already_remembered_osm_element_is_not_an_error(
    http: AsyncClient, owner: SignedIn,
) -> None:
    first = (await http.post("/places", json=osm_place_body("node/32", name="One"), headers=owner.headers)).json()
    kept = await make_place(http, owner, name="Kept")
    await _merge(http, owner, first, kept)
    # The same element exists again (a copy made before the merge was known); merging it is not a 500.
    async with unit_of_work() as db:
        await db.execute(
            text(
                "INSERT INTO place (user_id, client_id, provider, provider_ref, name, lat, lng) "
                "VALUES (:u, :c, 'osm', 'node/32', 'One again', 1, 1)"
            ),
            {"u": owner.user.id, "c": uuid.uuid4()},
        )
    second = (await http.get("/places", headers=owner.headers)).json()["items"]
    again = next(row for row in second if row["name"] == "One again")
    other = await make_place(http, owner, name="Other")

    merged = await _merge(http, owner, again, other)

    assert merged.status_code == 200
    replay = await http.post("/places", json=osm_place_body("node/32", name="One"), headers=owner.headers)
    assert replay.json()["id"] == other["id"]
