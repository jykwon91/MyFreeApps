"""Photos: upload through the API (cleaned, two sizes, pending then ready), signed URLs, delete, isolation."""
from __future__ import annotations

import io
import struct
import threading
import time
import uuid
import zlib
import asyncio

import pytest
from food_log_support import (
    FakeStorage,
    SignedIn,
    has_exif_or_gps,
    heic_with_gps,
    jpeg_with_gps,
    jpeg_with_xmp_and_iptc,
    make_dish,
    make_place,
    make_visit,
    png_bytes,
    png_with_gps_and_xmp,
)
from httpx import AsyncClient
from PIL import Image
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

from app.core.food_log_constants import (
    MAX_UPLOAD_PIXELS,
    MEDIA_FULL_MAX_EDGE,
    MEDIA_THUMB_MAX_EDGE,
    MEDIA_URL_TTL_SECONDS,
)
from app.services.food_log import media_service, photo_processing
from app.db.session import unit_of_work
from app.models.food_log.visit_media import VisitMedia


async def _visit(http: AsyncClient, who: SignedIn) -> dict[str, object]:
    return await make_visit(http, who, (await make_place(http, who))["id"])


async def _upload(
    http: AsyncClient, who: SignedIn, visit_id: object, content: bytes, *, content_type: str = "image/jpeg", **fields: object,
):
    data = {"client_id": str(uuid.uuid4()), **{key: str(value) for key, value in fields.items()}}
    return await http.post(
        f"/visits/{visit_id}/media", files={"file": ("photo.jpg", content, content_type)}, data=data, headers=who.headers,
    )


async def _rows(user_id: object) -> list[VisitMedia]:
    async with unit_of_work() as db:
        return list((await db.execute(select(VisitMedia).where(VisitMedia.user_id == user_id))).scalars().all())


async def test_a_photo_is_stored_without_exif_or_gps_in_two_sizes(http: AsyncClient, owner: SignedIn, storage: FakeStorage) -> None:
    original = jpeg_with_gps()
    assert has_exif_or_gps(original), "the fixture must carry GPS for this test to mean anything"
    visit = await _visit(http, owner)

    response = await _upload(http, owner, visit["id"], original)

    assert response.status_code == 201, response.text
    body = response.json()
    assert body["status"] == "ready"
    assert body["content_type"] == "image/jpeg"
    row = (await _rows(owner.user.id))[0]
    full, thumb = storage.objects[row.storage_key], storage.objects[row.thumb_key]
    assert not has_exif_or_gps(full)
    assert not has_exif_or_gps(thumb)
    assert b"TestCam" not in full + thumb
    with Image.open(io.BytesIO(full)) as image:
        assert max(image.size) == MEDIA_FULL_MAX_EDGE
    with Image.open(io.BytesIO(thumb)) as image:
        assert max(image.size) == MEDIA_THUMB_MAX_EDGE
    assert row.size_bytes == len(full)
    assert row.storage_key.startswith(f"food-log/{owner.user.id}/")


async def test_a_png_is_kept_as_a_png_and_small_images_are_not_enlarged(http: AsyncClient, owner: SignedIn, storage: FakeStorage) -> None:
    visit = await _visit(http, owner)

    response = await _upload(http, owner, visit["id"], png_bytes((300, 200)), content_type="image/png")

    assert response.status_code == 201, response.text
    assert response.json()["content_type"] == "image/png"
    row = (await _rows(owner.user.id))[0]
    with Image.open(io.BytesIO(storage.objects[row.storage_key])) as image:
        assert image.format == "PNG"
        assert image.size == (300, 200)
    with Image.open(io.BytesIO(storage.objects[row.thumb_key])) as image:
        assert image.size == (300, 200)


async def test_urls_are_signed_for_a_short_time_and_only_for_finished_photos(
    http: AsyncClient, owner: SignedIn, storage: FakeStorage,
) -> None:
    visit = await _visit(http, owner)
    await _upload(http, owner, visit["id"], jpeg_with_gps((800, 600)))
    storage.signed.clear()

    listed = await http.get(f"/visits/{visit['id']}/media", headers=owner.headers)

    photo = listed.json()[0]
    row = (await _rows(owner.user.id))[0]
    assert MEDIA_URL_TTL_SECONDS <= 15 * 60
    assert sorted(storage.signed) == sorted([(row.storage_key, MEDIA_URL_TTL_SECONDS), (row.thumb_key, MEDIA_URL_TTL_SECONDS)])
    assert f"expires={MEDIA_URL_TTL_SECONDS}" in photo["url"]
    assert photo["url"] != photo["thumb_url"]
    assert photo["expires_at"] is not None
    assert "storage_key" not in photo


async def test_a_pending_photo_has_no_urls(http: AsyncClient, owner: SignedIn, storage: FakeStorage) -> None:
    visit = await _visit(http, owner)
    storage.fail_uploads = True
    failed = await _upload(http, owner, visit["id"], jpeg_with_gps((800, 600)))
    storage.fail_uploads = False

    listed = await http.get(f"/visits/{visit['id']}/media", headers=owner.headers)

    assert failed.status_code == 503
    assert listed.json()[0]["status"] == "pending"
    assert listed.json()[0]["url"] is None
    assert listed.json()[0]["expires_at"] is None


async def test_a_failed_upload_leaves_a_pending_row_and_no_objects_and_a_retry_finishes_it(
    http: AsyncClient, owner: SignedIn, storage: FakeStorage,
) -> None:
    visit = await _visit(http, owner)
    client_id = uuid.uuid4()
    content = jpeg_with_gps((800, 600))
    storage.fail_uploads = True
    failed = await _upload(http, owner, visit["id"], content, client_id=client_id)
    storage.fail_uploads = False
    assert failed.status_code == 503

    pending = await _rows(owner.user.id)
    assert [row.status for row in pending] == ["pending"]
    assert storage.objects == {}

    retried = await _upload(http, owner, visit["id"], content, client_id=client_id)

    assert retried.status_code == 201
    rows = await _rows(owner.user.id)
    assert [row.status for row in rows] == ["ready"]
    assert set(storage.objects) == {rows[0].storage_key, rows[0].thumb_key}


async def test_an_offline_retry_of_the_same_client_id_is_one_photo(http: AsyncClient, owner: SignedIn, storage: FakeStorage) -> None:
    visit = await _visit(http, owner)
    client_id = uuid.uuid4()
    content = jpeg_with_gps((800, 600))

    first = await _upload(http, owner, visit["id"], content, client_id=client_id)
    replay = await _upload(http, owner, visit["id"], content, client_id=client_id)

    assert first.status_code == 201
    assert replay.status_code == 200
    assert replay.json()["id"] == first.json()["id"]
    assert len(storage.objects) == 2
    assert len(await _rows(owner.user.id)) == 1


async def test_a_photo_can_be_attached_to_a_dish_of_the_same_visit_only(http: AsyncClient, owner: SignedIn) -> None:
    visit = await _visit(http, owner)
    other_visit = await _visit(http, owner)
    dish = await make_dish(http, owner, visit["id"])
    other_dish = await make_dish(http, owner, other_visit["id"])
    content = jpeg_with_gps((400, 300))

    attached = await _upload(http, owner, visit["id"], content, dish_id=dish["id"], taken_at="2026-12-27T19:00:00Z")
    wrong_visit = await _upload(http, owner, visit["id"], content, dish_id=other_dish["id"])

    assert attached.status_code == 201
    assert attached.json()["dish_id"] == dish["id"]
    assert attached.json()["taken_at"].startswith("2026-12-27T19:00")
    assert wrong_visit.status_code == 404


async def test_deleting_a_dish_keeps_its_photo_on_the_visit(http: AsyncClient, owner: SignedIn, storage: FakeStorage) -> None:
    visit = await _visit(http, owner)
    dish = await make_dish(http, owner, visit["id"])
    await _upload(http, owner, visit["id"], jpeg_with_gps((400, 300)), dish_id=dish["id"])

    await http.delete(f"/dishes/{dish['id']}", headers=owner.headers)

    photos = (await http.get(f"/visits/{visit['id']}/media", headers=owner.headers)).json()
    assert len(photos) == 1
    assert photos[0]["dish_id"] is None
    assert len(storage.objects) == 2


async def test_files_that_are_not_photos_or_are_too_large_are_refused(
    http: AsyncClient, owner: SignedIn, storage: FakeStorage, monkeypatch: pytest.MonkeyPatch,
) -> None:
    visit = await _visit(http, owner)

    text_file = await _upload(http, owner, visit["id"], b"just some text", content_type="image/jpeg")
    pdf = await _upload(http, owner, visit["id"], b"%PDF-1.4 fake", content_type="application/pdf")
    empty = await _upload(http, owner, visit["id"], b"")
    monkeypatch.setattr("app.api.media.MAX_UPLOAD_BYTES", 1000)
    monkeypatch.setattr("app.services.food_log.photo_processing.MAX_UPLOAD_BYTES", 1000)
    too_large = await _upload(http, owner, visit["id"], jpeg_with_gps((800, 600)))

    assert text_file.status_code == 415
    assert pdf.status_code == 415
    assert empty.status_code == 415
    assert too_large.status_code == 413
    assert storage.objects == {}
    assert await _rows(owner.user.id) == []


async def test_a_naive_taken_at_is_refused(http: AsyncClient, owner: SignedIn) -> None:
    visit = await _visit(http, owner)

    response = await _upload(http, owner, visit["id"], jpeg_with_gps((400, 300)), taken_at="2026-12-27T19:00:00")

    assert response.status_code == 422


async def test_another_users_visit_and_photos_are_a_404(
    http: AsyncClient, owner: SignedIn, stranger: SignedIn, storage: FakeStorage,
) -> None:
    theirs_visit = await _visit(http, stranger)
    theirs = await _upload(http, stranger, theirs_visit["id"], jpeg_with_gps((400, 300)))
    objects_before = dict(storage.objects)

    upload = await _upload(http, owner, theirs_visit["id"], jpeg_with_gps((400, 300)))
    listing = await http.get(f"/visits/{theirs_visit['id']}/media", headers=owner.headers)
    delete = await http.delete(f"/media/{theirs.json()['id']}", headers=owner.headers)

    assert upload.status_code == 404
    assert listing.status_code == 404
    assert delete.status_code == 404
    assert storage.objects == objects_before
    assert (await _rows(owner.user.id)) == []


async def test_deleting_a_photo_removes_its_row_and_both_files(http: AsyncClient, owner: SignedIn, storage: FakeStorage) -> None:
    visit = await _visit(http, owner)
    photo = (await _upload(http, owner, visit["id"], jpeg_with_gps((400, 300)))).json()

    assert (await http.delete(f"/media/{photo['id']}", headers=owner.headers)).status_code == 204

    assert storage.objects == {}
    assert await _rows(owner.user.id) == []
    assert (await http.delete(f"/media/{photo['id']}", headers=owner.headers)).status_code == 404


async def test_deleting_a_visit_or_a_place_removes_the_files_too(http: AsyncClient, owner: SignedIn, storage: FakeStorage) -> None:
    place = await make_place(http, owner)
    visit_one = await make_visit(http, owner, place["id"])
    visit_two = await make_visit(http, owner, place["id"])
    await _upload(http, owner, visit_one["id"], jpeg_with_gps((400, 300)))
    await _upload(http, owner, visit_two["id"], jpeg_with_gps((400, 300)))
    assert len(storage.objects) == 4

    await http.delete(f"/visits/{visit_one['id']}", headers=owner.headers)
    assert len(storage.objects) == 2

    await http.delete(f"/places/{place['id']}", headers=owner.headers)
    assert storage.objects == {}
    assert await _rows(owner.user.id) == []


async def test_unauthenticated_media_routes_are_refused(http: AsyncClient) -> None:
    assert (await http.get(f"/visits/{uuid.uuid4()}/media")).status_code == 401
    assert (await http.delete(f"/media/{uuid.uuid4()}")).status_code == 401


async def test_the_database_refuses_a_photo_naming_a_dish_of_another_visit(http: AsyncClient, owner: SignedIn) -> None:
    first = await _visit(http, owner)
    second = await _visit(http, owner)
    dish = await make_dish(http, owner, first["id"])
    upload = await _upload(http, owner, second["id"], jpeg_with_gps((200, 200)))
    assert upload.status_code == 201

    with pytest.raises(IntegrityError):
        async with unit_of_work() as db:
            await db.execute(
                text("UPDATE visit_media SET dish_id = :dish WHERE id = :id"),
                {"dish": uuid.UUID(dish["id"]), "id": uuid.UUID(upload.json()["id"])},
            )


@pytest.mark.parametrize(
    ("content", "content_type", "stored_type"),
    [
        (jpeg_with_xmp_and_iptc(), "image/jpeg", "image/jpeg"),
        (png_with_gps_and_xmp(), "image/png", "image/png"),
        (heic_with_gps(), "image/heic", "image/jpeg"),
    ],
    ids=["jpeg-xmp-iptc", "png-exif-xmp", "heic-exif-xmp"],
)
async def test_xmp_iptc_and_heic_gps_are_stripped_from_both_stored_sizes(
    http: AsyncClient, owner: SignedIn, storage: FakeStorage, content: bytes, content_type: str, stored_type: str,
) -> None:
    assert has_exif_or_gps(content), "the fixture must carry metadata for this test to mean anything"
    visit = await _visit(http, owner)

    response = await _upload(http, owner, visit["id"], content, content_type=content_type)

    assert response.status_code == 201, response.text
    row = (await _rows(owner.user.id))[0]
    assert row.content_type == stored_type
    for key in (row.storage_key, row.thumb_key):
        assert not has_exif_or_gps(storage.objects[key])


def _png_header_declaring(width: int, height: int) -> bytes:
    """A few dozen bytes that say the image is ``width`` x ``height``: the pixel cap must refuse it before any decode."""
    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 0, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", b"") + chunk(b"IEND", b"")


async def test_an_image_one_pixel_over_the_cap_is_refused_with_the_stable_error_before_decoding(
    http: AsyncClient, owner: SignedIn, storage: FakeStorage,
) -> None:
    visit = await _visit(http, owner)
    width = 10_000
    over = _png_header_declaring(width, MAX_UPLOAD_PIXELS // width + 1)
    assert width * (MAX_UPLOAD_PIXELS // width + 1) > MAX_UPLOAD_PIXELS

    response = await _upload(http, owner, visit["id"], over, content_type="image/png")

    assert response.status_code == 413
    assert response.json()["detail"] == f"image dimensions exceed {MAX_UPLOAD_PIXELS} pixels"
    assert storage.objects == {}
    assert await _rows(owner.user.id) == []


async def test_a_48_megapixel_phone_photo_is_accepted(http: AsyncClient, owner: SignedIn, storage: FakeStorage) -> None:
    visit = await _visit(http, owner)
    out = io.BytesIO()
    Image.new("L", (8064, 6048), 128).save(out, format="JPEG", quality=60)

    response = await _upload(http, owner, visit["id"], out.getvalue())

    assert response.status_code == 201, response.text
    row = (await _rows(owner.user.id))[0]
    with Image.open(io.BytesIO(storage.objects[row.storage_key])) as full:
        assert max(full.size) == MEDIA_FULL_MAX_EDGE


async def test_photos_are_processed_one_at_a_time_and_off_the_event_loop(
    http: AsyncClient, owner: SignedIn, monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Two uploads at once never decode side by side: that is what bounds the memory a burst of big photos can take."""
    visit = await _visit(http, owner)
    lock = threading.Lock()
    state = {"active": 0, "peak": 0}
    real = photo_processing._clean_and_resize
    loop_thread = threading.get_ident()
    threads: list[int] = []

    def watched(content: bytes, declared: str | None):
        with lock:
            state["active"] += 1
            state["peak"] = max(state["peak"], state["active"])
            threads.append(threading.get_ident())
        try:
            time.sleep(0.05)  # stands in for the decode, long enough for an overlap to show
            return real(content, declared)
        finally:
            with lock:
                state["active"] -= 1

    monkeypatch.setattr(photo_processing, "_clean_and_resize", watched)

    responses = await asyncio.gather(*(_upload(http, owner, visit["id"], jpeg_with_gps((600, 400))) for _ in range(4)))

    assert [response.status_code for response in responses] == [201, 201, 201, 201]
    assert state["peak"] == 1
    assert loop_thread not in threads


async def test_a_visit_or_dish_deleted_between_the_check_and_the_insert_is_a_404_not_a_500(
    http: AsyncClient, owner: SignedIn, monkeypatch: pytest.MonkeyPatch,
) -> None:
    visit = await _visit(http, owner)
    gone = uuid.uuid4()

    async def checks_pass(*_: object, **__: object) -> None:
        return None

    monkeypatch.setattr(media_service, "_check_targets", checks_pass)

    no_visit = await _upload(http, owner, gone, jpeg_with_gps((200, 200)))
    no_dish = await _upload(http, owner, visit["id"], jpeg_with_gps((200, 200)), dish_id=gone)

    assert no_visit.status_code == 404
    assert no_dish.status_code == 404
    assert await _rows(owner.user.id) == []


async def test_a_cancelled_photo_job_keeps_its_slot_until_its_thread_is_done(monkeypatch: pytest.MonkeyPatch) -> None:
    entered, release, finished = threading.Event(), threading.Event(), threading.Event()
    calls: list[int] = []

    def blocked(content: bytes, declared: str | None) -> str:
        calls.append(1)
        entered.set()
        release.wait(10)
        finished.set()
        return "variants"

    monkeypatch.setattr(photo_processing, "_clean_and_resize", blocked)
    first = asyncio.create_task(photo_processing.clean_and_resize(b"x", None))
    await asyncio.get_running_loop().run_in_executor(None, entered.wait, 10)

    first.cancel()
    second = asyncio.create_task(photo_processing.clean_and_resize(b"y", None))
    for _ in range(10):
        await asyncio.sleep(0)

    # The cancelled job hasn't returned while its thread runs, and the next one hasn't started.
    assert not first.done()
    assert calls == [1]
    release.set()
    with pytest.raises(asyncio.CancelledError):
        await first
    assert finished.is_set()
    assert await second == "variants"
    assert calls == [1, 1]


async def test_an_upload_for_a_deleted_photo_is_refused_before_the_image_is_decoded(
    http: AsyncClient, owner: SignedIn, monkeypatch: pytest.MonkeyPatch,
) -> None:
    visit = await _visit(http, owner)
    client_id = uuid.uuid4()
    first = await _upload(http, owner, visit["id"], jpeg_with_gps((200, 200)), client_id=client_id)
    await http.delete(f"/media/{first.json()['id']}", headers=owner.headers)

    async def must_not_decode(*_: object) -> None:
        raise AssertionError("decoded the image of a deleted photo")

    monkeypatch.setattr(photo_processing, "clean_and_resize", must_not_decode)
    again = await _upload(http, owner, visit["id"], jpeg_with_gps((200, 200)), client_id=client_id)

    assert again.status_code == 410
