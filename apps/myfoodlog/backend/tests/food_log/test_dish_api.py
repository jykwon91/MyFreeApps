"""Dishes: create (idempotent), list, edit, delete, and isolation."""
from __future__ import annotations

import uuid

import pytest
from food_log_support import SignedIn, dish_body, make_dish, make_place, make_visit
from httpx import AsyncClient

from app.services.food_log import dish_service


async def _visit(http: AsyncClient, who: SignedIn) -> dict[str, object]:
    return await make_visit(http, who, (await make_place(http, who))["id"])


async def test_a_dish_is_created_listed_edited_and_deleted(http: AsyncClient, owner: SignedIn) -> None:
    visit = await _visit(http, owner)

    dish = await make_dish(http, owner, visit["id"], name="Brisket plate", reaction="loved", order_again=True)
    listed = await http.get("/dishes", params={"visit_id": visit["id"]}, headers=owner.headers)
    edited = await http.patch(f"/dishes/{dish['id']}", json={"name": "Brisket", "reaction": None}, headers=owner.headers)
    deleted = await http.delete(f"/dishes/{dish['id']}", headers=owner.headers)

    assert dish["source"] == "manual"
    assert dish["order_again"] is True
    assert [row["id"] for row in listed.json()] == [dish["id"]]
    assert edited.json()["name"] == "Brisket"
    assert edited.json()["reaction"] is None
    assert edited.json()["order_again"] is True
    assert deleted.status_code == 204
    assert (await http.get("/dishes", params={"visit_id": visit["id"]}, headers=owner.headers)).json() == []


async def test_an_offline_retry_of_the_same_client_id_is_one_dish(http: AsyncClient, owner: SignedIn) -> None:
    visit = await _visit(http, owner)
    payload = dish_body(visit["id"], name="Queso")

    first = await http.post("/dishes", json=payload, headers=owner.headers)
    replay = await http.post("/dishes", json={**payload, "name": "Changed"}, headers=owner.headers)

    assert first.status_code == 201
    assert replay.status_code == 200
    assert replay.json()["id"] == first.json()["id"]
    assert replay.json()["name"] == "Queso"


async def test_a_dish_for_an_unknown_or_foreign_visit_is_a_404(
    http: AsyncClient, owner: SignedIn, stranger: SignedIn,
) -> None:
    theirs = await _visit(http, stranger)

    assert (await http.post("/dishes", json=dish_body(uuid.uuid4()), headers=owner.headers)).status_code == 404
    assert (await http.post("/dishes", json=dish_body(theirs["id"]), headers=owner.headers)).status_code == 404
    assert (await http.get("/dishes", params={"visit_id": theirs["id"]}, headers=owner.headers)).status_code == 404


async def test_another_users_dish_is_a_404_for_edit_and_delete(
    http: AsyncClient, owner: SignedIn, stranger: SignedIn,
) -> None:
    theirs = await make_dish(http, stranger, (await _visit(http, stranger))["id"])

    assert (await http.patch(f"/dishes/{theirs['id']}", json={"name": "Mine now"}, headers=owner.headers)).status_code == 404
    assert (await http.delete(f"/dishes/{theirs['id']}", headers=owner.headers)).status_code == 404


async def test_a_dish_is_refused_for_a_blank_name_or_an_unknown_reaction(http: AsyncClient, owner: SignedIn) -> None:
    visit = await _visit(http, owner)

    for bad in (dish_body(visit["id"], name=""), dish_body(visit["id"], reaction="meh"), dish_body(visit["id"], source="extracted")):
        assert (await http.post("/dishes", json=bad, headers=owner.headers)).status_code == 422, bad


async def test_deleting_a_visit_deletes_its_dishes(http: AsyncClient, owner: SignedIn) -> None:
    visit = await _visit(http, owner)
    dish = await make_dish(http, owner, visit["id"])

    await http.delete(f"/visits/{visit['id']}", headers=owner.headers)

    assert (await http.patch(f"/dishes/{dish['id']}", json={"name": "x"}, headers=owner.headers)).status_code == 404


async def test_a_visit_deleted_between_the_check_and_the_insert_is_a_404_not_a_500(
    http: AsyncClient, owner: SignedIn, monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def visit_still_there(*_: object, **__: object) -> object:
        return object()

    monkeypatch.setattr(dish_service.visit_repository, "get_for_user", visit_still_there)

    response = await http.post("/dishes", json=dish_body(uuid.uuid4()), headers=owner.headers)

    assert response.status_code == 404
