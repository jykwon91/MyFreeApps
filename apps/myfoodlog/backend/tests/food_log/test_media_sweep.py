"""The nightly sweep: stale pending photos and objects no row names, and nothing else."""
from __future__ import annotations

import asyncio
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from food_log_support import FakeStorage, SignedIn, jpeg_with_gps, make_place, make_visit
from httpx import AsyncClient
from sqlalchemy import select, update

from app import cli
from app.core.food_log_constants import PENDING_MEDIA_MAX_AGE_HOURS
from app.db.session import unit_of_work
from app.models.food_log.visit_media import VisitMedia
from app.services.food_log import media_sweep_service


async def _visit(http: AsyncClient, who: SignedIn) -> dict[str, object]:
    return await make_visit(http, who, (await make_place(http, who))["id"])


async def _upload(http: AsyncClient, who: SignedIn, visit_id: object) -> dict[str, object]:
    response = await http.post(
        f"/visits/{visit_id}/media",
        files={"file": ("photo.jpg", jpeg_with_gps((400, 300)), "image/jpeg")},
        data={"client_id": str(uuid.uuid4())},
        headers=who.headers,
    )
    assert response.status_code == 201, response.text
    return response.json()


async def _make_pending(who: SignedIn, visit_id: object, storage: FakeStorage, *, age: timedelta, with_objects: bool) -> VisitMedia:
    prefix = f"food-log/{who.user.id}/{uuid.uuid4()}"
    row = VisitMedia(
        id=uuid.uuid4(), user_id=who.user.id, visit_id=visit_id, client_id=uuid.uuid4(),
        storage_key=f"{prefix}/photo.jpg", thumb_key=f"{prefix}/thumb.jpg", content_type="image/jpeg", status="pending",
    )
    async with unit_of_work() as db:
        db.add(row)
    async with unit_of_work() as db:
        await db.execute(update(VisitMedia).where(VisitMedia.id == row.id).values(created_at=datetime.now(timezone.utc) - age))
    if with_objects:
        storage.objects[row.storage_key] = b"half"
        storage.objects[row.thumb_key] = b"half"
    return row


async def _row_ids(who: SignedIn) -> set[uuid.UUID]:
    async with unit_of_work() as db:
        return set((await db.execute(select(VisitMedia.id).where(VisitMedia.user_id == who.user.id))).scalars())


async def test_a_pending_photo_past_the_age_limit_is_removed_with_its_objects(
    http: AsyncClient, owner: SignedIn, storage: FakeStorage,
) -> None:
    visit = await _visit(http, owner)
    stale = await _make_pending(owner, visit["id"], storage, age=timedelta(hours=PENDING_MEDIA_MAX_AGE_HOURS + 1), with_objects=True)

    result = await media_sweep_service.sweep_once(storage)

    assert result.stale_rows >= 1
    assert stale.id not in await _row_ids(owner)
    assert stale.storage_key not in storage.objects
    assert stale.thumb_key not in storage.objects


async def test_a_recent_pending_photo_is_left_alone(http: AsyncClient, owner: SignedIn, storage: FakeStorage) -> None:
    visit = await _visit(http, owner)
    fresh = await _make_pending(owner, visit["id"], storage, age=timedelta(hours=1), with_objects=True)

    await media_sweep_service.sweep_once(storage)

    assert fresh.id in await _row_ids(owner)
    assert fresh.storage_key in storage.objects


async def test_an_object_no_row_names_is_removed_and_a_finished_photos_files_are_kept(
    http: AsyncClient, owner: SignedIn, storage: FakeStorage,
) -> None:
    visit = await _visit(http, owner)
    photo = await _upload(http, owner, visit["id"])
    async with unit_of_work() as db:
        kept = (await db.execute(select(VisitMedia).where(VisitMedia.id == uuid.UUID(photo["id"])))).scalar_one()
    orphan = f"food-log/{owner.user.id}/{uuid.uuid4()}/photo.jpg"
    storage.objects[orphan] = b"left behind"
    unrelated = "something-else/file.bin"
    storage.objects[unrelated] = b"not ours"

    result = await media_sweep_service.sweep_once(storage)

    assert result.orphan_objects >= 1
    assert orphan not in storage.objects
    assert kept.storage_key in storage.objects
    assert kept.thumb_key in storage.objects
    assert unrelated in storage.objects


async def test_a_sweep_with_nothing_to_do_removes_nothing_and_a_second_run_is_harmless(
    http: AsyncClient, owner: SignedIn, storage: FakeStorage,
) -> None:
    visit = await _visit(http, owner)
    await _upload(http, owner, visit["id"])
    before = dict(storage.objects)

    first = await media_sweep_service.sweep_once(storage)
    second = await media_sweep_service.sweep_once(storage)

    assert storage.objects == before
    assert (first.stale_rows, first.orphan_objects) == (0, 0)
    assert (second.stale_rows, second.orphan_objects) == (0, 0)


async def test_the_cli_runs_the_sweep_once(
    http: AsyncClient, owner: SignedIn, storage: FakeStorage, capsys: pytest.CaptureFixture[str],
) -> None:
    storage.objects[f"food-log/{owner.user.id}/{uuid.uuid4()}/photo.jpg"] = b"left behind"

    status = await cli.run(["sweep-media"])

    assert status == 0
    assert "1 orphan objects" in capsys.readouterr().out
    assert storage.objects == {}


async def test_a_failing_sweep_does_not_stop_the_daily_loop(monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture) -> None:
    calls: list[int] = []

    async def failing(*_: object) -> None:
        calls.append(1)
        if len(calls) == 1:
            raise RuntimeError("storage down")
        raise asyncio.CancelledError

    monkeypatch.setattr(media_sweep_service, "sweep_once", failing)

    async def no_wait(_: float) -> None:
        return None

    monkeypatch.setattr(media_sweep_service.asyncio, "sleep", no_wait)

    with pytest.raises(asyncio.CancelledError):
        await media_sweep_service.run_forever(0)

    assert len(calls) == 2
    assert "media sweep failed" in caplog.text
