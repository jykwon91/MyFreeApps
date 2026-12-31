"""Exporting and deleting an account that owns places, visits, dishes, photos, merges and counters."""
from __future__ import annotations

import gc
import io
import json
import uuid
import time
import zipfile
from datetime import datetime, timezone

import pytest
from food_log_support import PASSWORD, FakeStorage, SignedIn, jpeg_with_gps, make_dish, make_place, make_visit, osm_place_body
from httpx import AsyncClient
from platform_shared.repositories.daily_quota_repo import get_daily_usage
from sqlalchemy import func, select, text

from app.core.export_archive_plan import ExportArchivePlan
from app.core.export_coverage import EXPORTED_TABLES
from app.core.export_slots import ExportSlot, export_slots
from app.core.food_log_constants import (
    EXPORT_ATTEMPTS_PER_USER,
    EXPORT_MAX_CONCURRENT,
    EXPORT_RETRY_AFTER_SECONDS,
)
from app.core.usage_bucket import UsageBucket
from app.db.session import unit_of_work
from app.models.food_log.deleted_record import DeletedRecord
from app.models.food_log.dish import Dish
from app.models.food_log.place import Place
from app.models.food_log.place_merge import PlaceMerge
from app.models.food_log.visit import Visit
from app.models.food_log.visit_media import VisitMedia
from app.models.user.user import User
from app.services.food_log import daily_cap_service
from app.services.user import account_service, export_archive


async def _populate(http: AsyncClient, who: SignedIn) -> dict[str, object]:
    place = await make_place(http, who, name="Taco Corner")
    merged_away = await make_place(http, who, name="Taco Korner")
    other = await http.post("/places", json=osm_place_body("node/77", name="OSM Cafe"), headers=who.headers)
    visit = await make_visit(http, who, merged_away["id"], reaction="loved", notes="Great salsa")
    dish = await make_dish(http, who, visit["id"], name="Al pastor")
    await http.post(f"/places/{merged_away['id']}/merge", json={"into_place_id": place["id"]}, headers=who.headers)
    photo = await http.post(
        f"/visits/{visit['id']}/media",
        files={"file": ("p.jpg", jpeg_with_gps((800, 600)), "image/jpeg")},
        data={"client_id": str(uuid.uuid4()), "dish_id": dish["id"]},
        headers=who.headers,
    )
    assert photo.status_code == 201, photo.text
    async with unit_of_work() as db:
        await daily_cap_service.try_charge(db, who.user.id, UsageBucket.PLACES)
        await daily_cap_service.try_charge(db, who.user.id, UsageBucket.EXTRACT)
    return {"place": place, "osm": other.json(), "visit": visit, "dish": dish, "photo": photo.json()}


async def _count(model: type, user_id: uuid.UUID) -> int:
    async with unit_of_work() as db:
        return int((await db.execute(select(func.count()).select_from(model).where(model.user_id == user_id))).scalar_one())  # type: ignore[attr-defined]


async def test_the_export_is_a_zip_with_every_table_and_every_photo_in_both_sizes(
    http: AsyncClient, owner: SignedIn, stranger: SignedIn, storage: FakeStorage,
) -> None:
    mine = await _populate(http, owner)
    await _populate(http, stranger)

    response = await http.get("/users/me/export", params={"format": "zip"}, headers=owner.headers)

    assert response.status_code == 200
    assert response.headers["content-type"] == "application/zip"
    assert response.headers["content-disposition"].startswith("attachment; filename=myfoodlog-export-")
    assert response.headers["content-disposition"].endswith(".zip")
    with zipfile.ZipFile(io.BytesIO(response.content)) as archive:
        payload = json.loads(archive.read("export.json"))
        assert set(EXPORTED_TABLES.values()) <= set(payload)
        assert payload["user"]["email"] == owner.user.email
        assert "hashed_password" not in json.dumps(payload)
        assert {row["name"] for row in payload["places"]} == {"Taco Corner", "OSM Cafe"}
        assert [row["id"] for row in payload["visits"]] == [mine["visit"]["id"]]
        assert [row["name"] for row in payload["dishes"]] == ["Al pastor"]
        assert [row["into_place_id"] for row in payload["place_merges"]] == [mine["place"]["id"]]
        (photo,) = payload["visit_media"]
        assert photo["id"] == mine["photo"]["id"]
        row = (await _media_rows(owner.user.id))[0]
        assert archive.read(photo["file"]) == storage.objects[row.storage_key]
        assert archive.read(photo["thumb_file"]) == storage.objects[row.thumb_key]
        assert sorted(archive.namelist()) == sorted(["export.json", "export-manifest.json", photo["file"], photo["thumb_file"]])
        manifest = json.loads(archive.read("export-manifest.json"))
        assert manifest["complete"] is True
        assert sorted(manifest["included_files"]) == sorted([photo["file"], photo["thumb_file"]])
    assert "storage_key" not in json.dumps(payload)


async def _media_rows(user_id: uuid.UUID) -> list[VisitMedia]:
    async with unit_of_work() as db:
        return list((await db.execute(select(VisitMedia).where(VisitMedia.user_id == user_id))).scalars())


async def test_the_export_of_an_empty_account_holds_the_profile_and_empty_lists(http: AsyncClient, owner: SignedIn) -> None:
    response = await http.get("/users/me/export", params={"format": "zip"}, headers=owner.headers)

    with zipfile.ZipFile(io.BytesIO(response.content)) as archive:
        payload = json.loads(archive.read("export.json"))
    assert [payload[key] for key in EXPORTED_TABLES.values()] == [[]] * len(EXPORTED_TABLES)
    assert datetime.fromisoformat(payload["exported_at"]).tzinfo == timezone.utc


async def test_a_finished_photo_whose_file_is_missing_is_left_out_and_named_in_the_manifest(
    http: AsyncClient, owner: SignedIn, storage: FakeStorage,
) -> None:
    mine = await _populate(http, owner)
    row = (await _media_rows(owner.user.id))[0]
    del storage.objects[row.thumb_key]

    response = await http.get("/users/me/export", params={"format": "zip"}, headers=owner.headers)

    assert response.status_code == 200
    with zipfile.ZipFile(io.BytesIO(response.content)) as archive:
        manifest = json.loads(archive.read("export-manifest.json"))
        photo = json.loads(archive.read("export.json"))["visit_media"][0]
        assert manifest["complete"] is False
        assert manifest["missing_files"] == [{"path": photo["thumb_file"], "reason": "KeyError"}]
        assert manifest["included_files"] == [photo["file"]]
        assert photo["thumb_file"] not in archive.namelist()
        assert archive.testzip() is None
    assert photo["id"] == mine["photo"]["id"]


def _slot() -> ExportSlot:
    slot = export_slots.try_acquire()
    assert slot is not None
    return slot


async def _archive_bytes(plan: ExportArchivePlan, storage: FakeStorage) -> bytes:
    return b"".join([chunk async for chunk in export_archive.stream_archive(plan, storage, _slot())])


async def _plan(http: AsyncClient, owner: SignedIn) -> ExportArchivePlan:
    await _populate(http, owner)
    async with unit_of_work() as db:
        user = await db.get(User, owner.user.id)
        return await account_service.prepare_export_archive(db, user)


async def test_a_slow_storage_cannot_stretch_the_export_past_its_budget_by_more_than_one_read(
    http: AsyncClient, owner: SignedIn, storage: FakeStorage, monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Each read takes 0.2 s against a 0.1 s budget: the read in flight finishes, the next is listed as timed out."""
    plan = await _plan(http, owner)
    reads = 0
    real = storage.download_file

    def slow_download(key: str) -> bytes:
        nonlocal reads
        reads += 1
        time.sleep(0.2)
        return real(key)

    monkeypatch.setattr(storage, "download_file", slow_download)
    monkeypatch.setattr(export_archive, "EXPORT_TIMEOUT_SECONDS", 0.1)

    started = time.monotonic()
    data = await _archive_bytes(plan, storage)

    assert time.monotonic() - started < 1.0
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        manifest = json.loads(archive.read("export-manifest.json"))
        assert reads == 1
        assert len(manifest["included_files"]) == 1
        assert [entry["reason"] for entry in manifest["missing_files"]] == ["timeout"]
        assert manifest["complete"] is False


async def test_when_the_whole_export_is_out_of_time_the_rest_is_listed_not_dropped(
    http: AsyncClient, owner: SignedIn, storage: FakeStorage, monkeypatch: pytest.MonkeyPatch,
) -> None:
    plan = await _plan(http, owner)
    monkeypatch.setattr(export_archive, "EXPORT_TIMEOUT_SECONDS", 0)

    with zipfile.ZipFile(io.BytesIO(await _archive_bytes(plan, storage))) as archive:
        manifest = json.loads(archive.read("export-manifest.json"))
        assert manifest["included_files"] == []
        assert {entry["reason"] for entry in manifest["missing_files"]} == {"timeout"}
        assert len(manifest["missing_files"]) == 2
        assert "export.json" in archive.namelist()
        assert archive.testzip() is None


async def test_the_export_slots_are_limited_and_come_back_when_a_stream_ends_or_is_dropped(
    http: AsyncClient, owner: SignedIn, storage: FakeStorage,
) -> None:
    plan = await _plan(http, owner)
    held = [_slot() for _ in range(EXPORT_MAX_CONCURRENT)]
    assert export_slots.try_acquire() is None

    held[0].release()
    held[0].release()  # releasing twice gives back one
    finished = _slot()
    assert export_slots.try_acquire() is None
    [chunk async for chunk in export_archive.stream_archive(plan, storage, finished)]
    dropped = export_archive.stream_archive(plan, storage, _slot())
    del dropped
    gc.collect()

    assert export_slots.free == 1
    held[1].release()
    assert export_slots.free == EXPORT_MAX_CONCURRENT


async def test_a_third_concurrent_zip_export_is_refused_with_retry_after(http: AsyncClient, owner: SignedIn) -> None:
    held = [_slot() for _ in range(EXPORT_MAX_CONCURRENT)]
    try:
        refused = await http.get("/users/me/export", params={"format": "zip"}, headers=owner.headers)
        json_export = await http.get("/users/me/export", headers=owner.headers)
    finally:
        for slot in held:
            slot.release()

    assert refused.status_code == 429
    assert refused.headers["retry-after"] == str(EXPORT_RETRY_AFTER_SECONDS)
    assert json_export.status_code == 200
    assert export_slots.free == EXPORT_MAX_CONCURRENT


async def test_the_zip_streams_bytes_before_the_next_photo_is_read(
    http: AsyncClient, owner: SignedIn, storage: FakeStorage, monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Memory holds one photo at a time: by the time a photo is fetched, the bytes before it have already been handed on."""
    plan = await _plan(http, owner)
    produced = 0
    seen_when_fetched: list[int] = []
    real = export_archive.async_storage.download_file

    async def recording(client: FakeStorage, key: str) -> bytes:
        seen_when_fetched.append(produced)
        return await real(client, key)

    monkeypatch.setattr(export_archive.async_storage, "download_file", recording)

    async for chunk in export_archive.stream_archive(plan, storage, _slot()):
        produced += len(chunk)

    assert len(seen_when_fetched) == 2
    assert all(count > 0 for count in seen_when_fetched)
    assert seen_when_fetched[1] > seen_when_fetched[0]


async def test_an_unfinished_photo_is_not_in_the_export(http: AsyncClient, owner: SignedIn, storage: FakeStorage) -> None:
    visit = await make_visit(http, owner, (await make_place(http, owner))["id"])
    storage.fail_uploads = True
    await http.post(
        f"/visits/{visit['id']}/media",
        files={"file": ("p.jpg", jpeg_with_gps((400, 300)), "image/jpeg")},
        data={"client_id": str(uuid.uuid4())},
        headers=owner.headers,
    )

    response = await http.get("/users/me/export", params={"format": "zip"}, headers=owner.headers)

    with zipfile.ZipFile(io.BytesIO(response.content)) as archive:
        assert json.loads(archive.read("export.json"))["visit_media"] == []
        assert archive.namelist() == ["export.json", "export-manifest.json"]


async def test_the_default_export_is_the_json_alone_with_the_photos_listed_but_not_attached(
    http: AsyncClient, owner: SignedIn, storage: FakeStorage,
) -> None:
    mine = await _populate(http, owner)

    response = await http.get("/users/me/export", headers=owner.headers)

    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/json")
    assert response.headers["content-disposition"].endswith(".json")
    payload = response.json()
    assert set(EXPORTED_TABLES.values()) <= set(payload)
    assert [row["id"] for row in payload["visit_media"]] == [mine["photo"]["id"]]
    assert payload["visit_media"][0]["file"] is None
    assert "storage_key" not in response.text


async def test_an_unknown_export_format_is_refused(http: AsyncClient, owner: SignedIn) -> None:
    assert (await http.get("/users/me/export", params={"format": "xml"}, headers=owner.headers)).status_code == 422


async def test_the_export_needs_a_signed_in_user(http: AsyncClient) -> None:
    assert (await http.get("/users/me/export")).status_code == 401


async def test_prepare_deletion_then_commit_leaves_no_rows_no_files_and_no_counters(
    http: AsyncClient, new_user, storage: FakeStorage,
) -> None:
    doomed = await new_user()
    survivor = await new_user()
    await _populate(http, doomed)
    await _populate(http, survivor)
    survivor_files = {key for key in storage.objects if f"/{survivor.user.id}/" in key}
    assert len(storage.objects) == 4

    async with unit_of_work() as db:
        user = await db.get(User, doomed.user.id)
        after_commit = await account_service.prepare_deletion(db, user)
        await db.delete(user)
    after_commit()

    for model in (Place, Visit, Dish, VisitMedia, PlaceMerge):
        assert await _count(model, doomed.user.id) == 0, model
        assert await _count(model, survivor.user.id) > 0, model
    assert {key for key in storage.objects} == survivor_files
    async with unit_of_work() as db:
        for bucket in UsageBucket:
            assert await get_daily_usage(db, bucket=daily_cap_service.bucket_for(doomed.user.id, bucket)) == 0
            assert await get_daily_usage(db, bucket=daily_cap_service.bucket_for(survivor.user.id, bucket)) == 1
        leftovers = (await db.execute(text("SELECT count(*) FROM visit WHERE user_id = :u"), {"u": doomed.user.id})).scalar_one()
    assert leftovers == 0


async def test_pending_photos_files_are_removed_with_the_account_too(
    http: AsyncClient, new_user, storage: FakeStorage,
) -> None:
    doomed = await new_user()
    visit = await make_visit(http, doomed, (await make_place(http, doomed))["id"])
    storage.fail_uploads = True
    await http.post(
        f"/visits/{visit['id']}/media",
        files={"file": ("p.jpg", jpeg_with_gps((400, 300)), "image/jpeg")},
        data={"client_id": str(uuid.uuid4())},
        headers=doomed.headers,
    )
    storage.fail_uploads = False
    row = (await _media_rows(doomed.user.id))[0]
    assert row.status == "pending"
    storage.objects[row.storage_key] = b"half written"

    async with unit_of_work() as db:
        user = await db.get(User, doomed.user.id)
        after_commit = await account_service.prepare_deletion(db, user)
        await db.delete(user)
    after_commit()

    assert storage.objects == {}


async def test_deleting_the_account_through_the_route_removes_rows_files_and_counters(
    http: AsyncClient, new_user, storage: FakeStorage,
) -> None:
    doomed = await new_user()
    await _populate(http, doomed)
    assert len(storage.objects) == 2

    response = await http.request(
        "DELETE", "/users/me", json={"password": PASSWORD, "confirm_email": doomed.user.email}, headers=doomed.headers,
    )

    assert response.status_code == 204, response.text
    for model in (Place, Visit, Dish, VisitMedia, PlaceMerge):
        assert await _count(model, doomed.user.id) == 0, model
    assert storage.objects == {}
    async with unit_of_work() as db:
        for bucket in UsageBucket:
            assert await get_daily_usage(db, bucket=daily_cap_service.bucket_for(doomed.user.id, bucket)) == 0


async def test_exports_are_limited_per_user(http: AsyncClient, owner: SignedIn, stranger: SignedIn) -> None:
    for _ in range(EXPORT_ATTEMPTS_PER_USER):
        assert (await http.get("/users/me/export", headers=owner.headers)).status_code == 200

    refused = await http.get("/users/me/export", headers=owner.headers)

    assert refused.status_code == 429
    assert (await http.get("/users/me/export", headers=stranger.headers)).status_code == 200


async def test_deleting_the_account_removes_the_remembered_deletions_too(http: AsyncClient, new_user) -> None:
    doomed = await new_user()
    place = await make_place(http, doomed)
    await http.delete(f"/places/{place['id']}", headers=doomed.headers)
    assert await _count(DeletedRecord, doomed.user.id) == 1

    async with unit_of_work() as db:
        user = await db.get(User, doomed.user.id)
        after_commit = await account_service.prepare_deletion(db, user)
        await db.delete(user)
    after_commit()

    assert await _count(DeletedRecord, doomed.user.id) == 0
