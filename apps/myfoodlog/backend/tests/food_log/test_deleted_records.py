"""A create replayed after its record was deleted is refused (410), never brought back."""
from __future__ import annotations

import uuid

import pytest
from food_log_support import FakeStorage, SignedIn, dish_body, jpeg_with_gps, make_place, make_visit, place_body, visit_body
from httpx import AsyncClient
from sqlalchemy import func, select

from app.db.session import unit_of_work
from app.models.food_log.deleted_record import DeletedRecord


def _assert_gone(response) -> None:
    assert response.status_code == 410, response.text
    assert response.json()["detail"]["code"] == "record_deleted"


async def test_a_place_deleted_then_created_again_by_a_stale_write_is_gone(http: AsyncClient, owner: SignedIn) -> None:
    body = place_body()
    created = await http.post("/places", json=body, headers=owner.headers)
    await http.delete(f"/places/{created.json()['id']}", headers=owner.headers)

    _assert_gone(await http.post("/places", json=body, headers=owner.headers))

    assert (await http.get("/places", headers=owner.headers)).json()["items"] == []


async def test_a_visit_deleted_then_created_again_by_a_stale_write_is_gone(http: AsyncClient, owner: SignedIn) -> None:
    place = await make_place(http, owner)
    body = visit_body(place["id"])
    created = await http.post("/visits", json=body, headers=owner.headers)
    await http.delete(f"/visits/{created.json()['id']}", headers=owner.headers)

    _assert_gone(await http.post("/visits", json=body, headers=owner.headers))

    assert (await http.get("/visits", headers=owner.headers)).json()["items"] == []


async def test_a_dish_deleted_then_created_again_by_a_stale_write_is_gone(http: AsyncClient, owner: SignedIn) -> None:
    visit = await make_visit(http, owner, (await make_place(http, owner))["id"])
    body = dish_body(visit["id"])
    created = await http.post("/dishes", json=body, headers=owner.headers)
    await http.delete(f"/dishes/{created.json()['id']}", headers=owner.headers)

    _assert_gone(await http.post("/dishes", json=body, headers=owner.headers))

    assert (await http.get("/dishes", params={"visit_id": visit["id"]}, headers=owner.headers)).json() == []


async def test_a_photo_deleted_then_uploaded_again_by_a_stale_write_is_gone_and_stores_nothing(
    http: AsyncClient, owner: SignedIn, storage: FakeStorage,
) -> None:
    visit = await make_visit(http, owner, (await make_place(http, owner))["id"])
    client_id = str(uuid.uuid4())
    content = jpeg_with_gps((400, 300))
    first = await http.post(
        f"/visits/{visit['id']}/media", files={"file": ("p.jpg", content, "image/jpeg")}, data={"client_id": client_id},
        headers=owner.headers,
    )
    await http.delete(f"/media/{first.json()['id']}", headers=owner.headers)

    again = await http.post(
        f"/visits/{visit['id']}/media", files={"file": ("p.jpg", content, "image/jpeg")}, data={"client_id": client_id},
        headers=owner.headers,
    )

    _assert_gone(again)
    assert storage.objects == {}


async def test_deleting_a_place_remembers_the_place_only_and_a_visit_under_it_is_a_404(http: AsyncClient, owner: SignedIn) -> None:
    place = await make_place(http, owner)
    visit_request = visit_body(place["id"])
    await http.post("/visits", json=visit_request, headers=owner.headers)
    await http.delete(f"/places/{place['id']}", headers=owner.headers)

    replay = await http.post("/visits", json=visit_request, headers=owner.headers)

    assert replay.status_code == 404
    async with unit_of_work() as db:
        entities = (await db.execute(select(DeletedRecord.entity).where(DeletedRecord.user_id == owner.user.id))).scalars().all()
    assert entities == ["place"]


async def test_the_same_client_id_may_be_a_different_record_for_another_user(
    http: AsyncClient, owner: SignedIn, stranger: SignedIn,
) -> None:
    body = place_body()
    created = await http.post("/places", json=body, headers=owner.headers)
    await http.delete(f"/places/{created.json()['id']}", headers=owner.headers)

    assert (await http.post("/places", json=body, headers=stranger.headers)).status_code == 201


async def test_a_delete_that_commits_between_the_insert_and_the_check_still_refuses_the_create(
    http: AsyncClient, owner: SignedIn, monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The check runs after the insert in the create's own transaction, so a racing delete is seen and the insert rolls back."""
    from app.repositories.food_log import dish_repository, deleted_record_repository
    from app.core.deleted_entity import DeletedEntity

    visit = await make_visit(http, owner, (await make_place(http, owner))["id"])
    body = dish_body(visit["id"])
    real_insert = dish_repository.insert_idempotent

    async def insert_then_a_delete_commits(db, values):
        result = await real_insert(db, values)
        async with unit_of_work() as other:
            await deleted_record_repository.add(other, owner.user.id, DeletedEntity.DISH, [values["client_id"]])
        return result

    monkeypatch.setattr(dish_repository, "insert_idempotent", insert_then_a_delete_commits)

    _assert_gone(await http.post("/dishes", json=body, headers=owner.headers))

    monkeypatch.undo()
    assert (await http.get("/dishes", params={"visit_id": visit["id"]}, headers=owner.headers)).json() == []
    async with unit_of_work() as db:
        assert (await db.execute(select(func.count()).select_from(DeletedRecord).where(DeletedRecord.user_id == owner.user.id))).scalar_one() == 1
