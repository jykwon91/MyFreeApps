"""Visits: create (idempotent), read, list, edit, delete, would-return list state, and isolation."""
from __future__ import annotations

import uuid

import pytest
from food_log_support import ARRIVED, LEFT, SignedIn, make_dish, make_place, make_visit, png_bytes, visit_body
from httpx import AsyncClient
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.core.food_log_constants import VISIT_NOTES_MAX_LENGTH
from app.db.session import unit_of_work
from app.models.food_log.place import Place
from app.services.food_log import visit_service


async def _place_state(http: AsyncClient, who: SignedIn, place_id: object) -> str | None:
    return (await http.get(f"/places/{place_id}", headers=who.headers)).json()["list_state"]


async def test_a_visit_is_created_and_read_back(http: AsyncClient, owner: SignedIn) -> None:
    place = await make_place(http, owner)

    created = await http.post(
        "/visits",
        json=visit_body(place["id"], left_at=LEFT, reaction="loved", notes="Great salsa\nand chips"),
        headers=owner.headers,
    )

    assert created.status_code == 201
    body = created.json()
    assert body["place_id"] == place["id"]
    assert body["reaction"] == "loved"
    assert body["notes"] == "Great salsa\nand chips"
    assert body["local_tz"] == "America/Chicago"
    assert (await http.get(f"/visits/{body['id']}", headers=owner.headers)).json() == body


async def test_an_offline_retry_of_the_same_client_id_is_one_visit(http: AsyncClient, owner: SignedIn) -> None:
    place = await make_place(http, owner)
    payload = visit_body(place["id"], notes="first")

    first = await http.post("/visits", json=payload, headers=owner.headers)
    replay = await http.post("/visits", json={**payload, "notes": "second"}, headers=owner.headers)

    assert first.status_code == 201
    assert replay.status_code == 200
    assert replay.json()["id"] == first.json()["id"]
    assert replay.json()["notes"] == "first"
    assert len((await http.get("/visits", headers=owner.headers)).json()["items"]) == 1


async def test_a_visit_stores_no_device_position(http: AsyncClient, owner: SignedIn) -> None:
    place = await make_place(http, owner)

    refused = await http.post("/visits", json=visit_body(place["id"], lat=1.0, lng=2.0, device_lat=3.0), headers=owner.headers)
    created = await make_visit(http, owner, place["id"])

    assert refused.status_code == 422
    assert not {"lat", "lng", "latitude", "longitude"} & set(created)


async def test_a_visit_for_an_unknown_place_or_another_users_place_is_a_404(
    http: AsyncClient, owner: SignedIn, stranger: SignedIn,
) -> None:
    theirs = await make_place(http, stranger)

    unknown = await http.post("/visits", json=visit_body(uuid.uuid4()), headers=owner.headers)
    foreign = await http.post("/visits", json=visit_body(theirs["id"]), headers=owner.headers)

    assert unknown.status_code == 404
    assert foreign.status_code == 404


async def test_times_must_carry_a_zone_and_depart_after_arriving(http: AsyncClient, owner: SignedIn) -> None:
    place = await make_place(http, owner)
    for bad in (
        visit_body(place["id"], visited_at="2026-12-27T18:30:00"),
        visit_body(place["id"], left_at="2026-12-27T17:00:00Z"),
        visit_body(place["id"], local_tz="Mars/Olympus"),
        visit_body(place["id"], reaction="amazing"),
        visit_body(place["id"], notes="bad\x00note"),
    ):
        assert (await http.post("/visits", json=bad, headers=owner.headers)).status_code == 422, bad


async def test_would_return_sets_the_places_go_back_or_skip_state(http: AsyncClient, owner: SignedIn) -> None:
    place = await make_place(http, owner)
    assert await _place_state(http, owner, place["id"]) is None

    visit = await make_visit(http, owner, place["id"], would_return=True)
    assert await _place_state(http, owner, place["id"]) == "go_back"

    await http.patch(f"/visits/{visit['id']}", json={"would_return": False}, headers=owner.headers)
    assert await _place_state(http, owner, place["id"]) == "skip"


async def test_a_visit_without_would_return_leaves_the_places_state_alone(http: AsyncClient, owner: SignedIn) -> None:
    place = await make_place(http, owner)
    await http.patch(f"/places/{place['id']}", json={"list_state": "skip"}, headers=owner.headers)

    visit = await make_visit(http, owner, place["id"])
    await http.patch(f"/visits/{visit['id']}", json={"reaction": "fine"}, headers=owner.headers)

    assert await _place_state(http, owner, place["id"]) == "skip"


async def test_the_reaction_and_departure_are_patched_and_cleared(http: AsyncClient, owner: SignedIn) -> None:
    place = await make_place(http, owner)
    visit = await make_visit(http, owner, place["id"], reaction="fine")
    path = f"/visits/{visit['id']}"

    edited = await http.patch(path, json={"reaction": "loved", "left_at": LEFT, "notes": "Better than I thought"}, headers=owner.headers)
    cleared = await http.patch(path, json={"reaction": None}, headers=owner.headers)

    assert edited.json()["reaction"] == "loved"
    assert edited.json()["left_at"].startswith("2026-12-27T20:00:00")
    assert cleared.json()["reaction"] is None
    assert cleared.json()["notes"] == "Better than I thought"


async def test_a_patch_that_leaves_before_arriving_is_a_422(http: AsyncClient, owner: SignedIn) -> None:
    place = await make_place(http, owner)
    visit = await make_visit(http, owner, place["id"], left_at=LEFT)

    response = await http.patch(f"/visits/{visit['id']}", json={"left_at": "2026-12-27T10:00:00Z"}, headers=owner.headers)

    assert response.status_code == 422
    assert (await http.get(f"/visits/{visit['id']}", headers=owner.headers)).json()["left_at"].startswith("2026-12-27T20:00")


async def test_a_nudge_is_dismissed_and_undismissed(http: AsyncClient, owner: SignedIn) -> None:
    place = await make_place(http, owner)
    visit = await make_visit(http, owner, place["id"])
    path = f"/visits/{visit['id']}"

    dismissed = await http.patch(path, json={"nudge_dismissed": True}, headers=owner.headers)
    restored = await http.patch(path, json={"nudge_dismissed": False}, headers=owner.headers)

    assert dismissed.json()["nudge_dismissed_at"] is not None
    assert restored.json()["nudge_dismissed_at"] is None


async def test_the_list_is_newest_first_filtered_by_place_and_paged(http: AsyncClient, owner: SignedIn) -> None:
    place = await make_place(http, owner)
    other = await make_place(http, owner, name="Elsewhere")
    days = ["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23"]
    for day in days:
        await make_visit(http, owner, place["id"], visited_at=f"{day}T18:00:00Z")
    await make_visit(http, owner, other["id"], visited_at="2026-12-24T18:00:00Z")

    first = (await http.get("/visits", params={"place_id": place["id"], "limit": 3}, headers=owner.headers)).json()
    second = (await http.get("/visits", params={"place_id": place["id"], "limit": 3, "cursor": first["next_cursor"]}, headers=owner.headers)).json()

    seen = [row["visited_at"][:10] for row in first["items"] + second["items"]]
    assert seen == list(reversed(days))
    assert first["has_more"] is True
    assert second["has_more"] is False
    assert (await http.get("/visits", params={"cursor": "junk"}, headers=owner.headers)).status_code == 400


async def test_another_users_visit_is_a_404_for_every_route(
    http: AsyncClient, owner: SignedIn, stranger: SignedIn,
) -> None:
    theirs = await make_visit(http, stranger, (await make_place(http, stranger))["id"])
    path = f"/visits/{theirs['id']}"

    assert (await http.get(path, headers=owner.headers)).status_code == 404
    assert (await http.patch(path, json={"reaction": "skip"}, headers=owner.headers)).status_code == 404
    assert (await http.delete(path, headers=owner.headers)).status_code == 404
    assert (await http.get("/visits", headers=owner.headers)).json()["items"] == []
    assert (await http.get(path, headers=stranger.headers)).json()["reaction"] is None


async def test_deleting_a_visit_removes_it(http: AsyncClient, owner: SignedIn) -> None:
    place = await make_place(http, owner)
    visit = await make_visit(http, owner, place["id"])

    assert (await http.delete(f"/visits/{visit['id']}", headers=owner.headers)).status_code == 204
    assert (await http.get(f"/visits/{visit['id']}", headers=owner.headers)).status_code == 404
    assert (await http.get(f"/places/{place['id']}", headers=owner.headers)).status_code == 200


async def test_arrival_time_is_stored_as_the_instant_sent(http: AsyncClient, owner: SignedIn) -> None:
    place = await make_place(http, owner)

    visit = await make_visit(http, owner, place["id"], visited_at="2026-12-27T12:30:00-06:00")

    assert visit["visited_at"].startswith("2026-12-27T18:30:00")
    assert ARRIVED.startswith("2026-12-27T18:30")


async def test_a_place_deleted_between_the_check_and_the_insert_is_a_404_not_a_500(
    http: AsyncClient, owner: SignedIn, monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def place_still_there(*_: object, **__: object) -> Place:
        return Place(id=uuid.uuid4())

    monkeypatch.setattr(visit_service.place_service, "resolve_place", place_still_there)

    response = await http.post("/visits", json=visit_body(uuid.uuid4()), headers=owner.headers)

    assert response.status_code == 404


async def test_the_database_refuses_notes_over_the_limit(http: AsyncClient, owner: SignedIn) -> None:
    visit = await make_visit(http, owner, (await make_place(http, owner))["id"])

    with pytest.raises(IntegrityError):
        async with unit_of_work() as db:
            await db.execute(
                text("UPDATE visit SET notes = repeat('a', :n) WHERE id = :id"),
                {"n": VISIT_NOTES_MAX_LENGTH + 1, "id": uuid.UUID(visit["id"])},
            )


async def test_the_list_carries_each_visits_place_name_dishes_and_photos(http: AsyncClient, owner: SignedIn, stranger: SignedIn) -> None:
    place = await make_place(http, owner, name="Noodle House")
    busy = await make_visit(http, owner, place["id"], visited_at="2026-12-27T18:00:00Z")
    empty = await make_visit(http, owner, place["id"], visited_at="2026-12-20T18:00:00Z")
    dish = await make_dish(http, owner, busy["id"], name="Pad thai")
    uploaded = await http.post(
        f"/visits/{busy['id']}/media",
        files={"file": ("photo.png", png_bytes(), "image/png")},
        data={"client_id": str(uuid.uuid4())},
        headers=owner.headers,
    )
    strangers_place = await make_place(http, stranger, name="Elsewhere")
    strangers_visit = await make_visit(http, stranger, strangers_place["id"])
    await make_dish(http, stranger, strangers_visit["id"], name="Not yours")

    items = (await http.get("/visits", headers=owner.headers)).json()["items"]

    assert [item["id"] for item in items] == [busy["id"], empty["id"]]
    assert {item["place_name"] for item in items} == {"Noodle House"}
    assert [d["id"] for d in items[0]["dishes"]] == [dish["id"]]
    assert [m["id"] for m in items[0]["media"]] == [uploaded.json()["id"]]
    assert items[0]["media"][0]["thumb_url"] is not None
    assert items[1]["dishes"] == [] and items[1]["media"] == []
    by_place = (await http.get("/visits", params={"place_id": place["id"]}, headers=owner.headers)).json()["items"]
    assert [item["id"] for item in by_place] == [busy["id"], empty["id"]]
