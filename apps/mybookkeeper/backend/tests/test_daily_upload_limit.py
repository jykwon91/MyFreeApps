"""The daily upload limit counts files still waiting to be read, for the person across all their organizations.

It used to count finished reads in one organization, so files queued faster than
they were read went past it, and each new organization started a fresh count.
"""
import io
import uuid
import zipfile
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.context import RequestContext, worker_context
from app.core.document_constants import EXTRACTION_CLAIM_LIFETIME_SECONDS
from app.core.storage import get_storage
from app.core.upload_errors import upload_error_status
from app.models.documents.document import Document
from app.repositories import usage_log_repo
from app.services.documents.document_upload_service import accept_upload


@pytest.fixture(autouse=True)
def _small_limit(db: AsyncSession, monkeypatch: pytest.MonkeyPatch) -> None:
    @asynccontextmanager
    async def _fake_uow():
        yield db

    monkeypatch.setattr("app.services.documents.document_upload_service.unit_of_work", _fake_uow)
    monkeypatch.setattr(settings, "max_uploads_per_user_per_day", 2)


async def _upload(ctx: RequestContext, name: str, **kwargs: bool) -> dict:
    return await accept_upload(
        ctx, content=f"%PDF-1.4 {name}".encode(), filename=name, content_type="application/pdf", **kwargs,
    )


async def test_files_still_waiting_to_be_read_use_up_the_limit() -> None:
    ctx = worker_context(uuid.uuid4(), uuid.uuid4())
    await _upload(ctx, "a.pdf")
    await _upload(ctx, "b.pdf")

    with pytest.raises(ValueError, match="Daily upload limit reached"):
        await _upload(ctx, "c.pdf")


async def test_a_second_organization_shares_the_same_limit(db: AsyncSession) -> None:
    user_id = uuid.uuid4()
    await usage_log_repo.create(db, uuid.uuid4(), user_id, "pdf", 10)
    await _upload(worker_context(uuid.uuid4(), user_id), "a.pdf")

    with pytest.raises(ValueError, match="Daily upload limit reached"):
        await _upload(worker_context(uuid.uuid4(), user_id), "b.pdf")


async def test_a_member_does_not_use_up_another_members_limit() -> None:
    org_id = uuid.uuid4()
    first, second = worker_context(org_id, uuid.uuid4()), worker_context(org_id, uuid.uuid4())
    await _upload(first, "a.pdf")
    await _upload(first, "b.pdf")

    assert (await _upload(second, "c.pdf"))["batch_total"] == 1


async def test_files_never_sent_to_claude_do_not_count(db: AsyncSession) -> None:
    ctx = worker_context(uuid.uuid4(), uuid.uuid4())
    await _upload(ctx, "terms.pdf", reference_only=True)
    removed = await db.get(Document, uuid.UUID((await _upload(ctx, "a.pdf"))["document_id"]))
    assert removed is not None
    await db.delete(removed)
    await _upload(ctx, "b.pdf")

    assert (await _upload(ctx, "c.pdf"))["batch_total"] == 1


def _zip_of(count: int) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as archive:
        for n in range(count):
            archive.writestr(f"{n}.pdf", f"%PDF-1.4 zipped {n}".encode())
    return buf.getvalue()


async def _upload_zip(ctx: RequestContext, count: int) -> dict:
    return await accept_upload(
        ctx, content=_zip_of(count), filename="bills.zip", content_type="application/zip",
    )


async def test_a_zip_with_more_files_than_are_left_is_refused_and_says_how_many() -> None:
    ctx = worker_context(uuid.uuid4(), uuid.uuid4())
    await _upload(ctx, "a.pdf")
    get_storage().upload_file.reset_mock()

    with pytest.raises(ValueError, match="This has 2 files.*1 left today") as refused:
        await _upload_zip(ctx, 2)

    assert upload_error_status(str(refused.value)) == 429
    get_storage().upload_file.assert_not_called()


async def test_a_zip_that_uses_exactly_what_is_left_is_accepted() -> None:
    assert (await _upload_zip(worker_context(uuid.uuid4(), uuid.uuid4()), 2))["batch_total"] == 2


@pytest.mark.parametrize(("claim_age", "counts"), [
    (EXTRACTION_CLAIM_LIFETIME_SECONDS - 60, True),
    (EXTRACTION_CLAIM_LIFETIME_SECONDS + 60, False),
])
async def test_a_file_left_half_read_by_a_dead_worker_stops_counting(
    db: AsyncSession, claim_age: int, counts: bool,
) -> None:
    ctx = worker_context(uuid.uuid4(), uuid.uuid4())
    claimed = await db.get_one(Document, uuid.UUID((await _upload(ctx, "a.pdf"))["document_id"]))
    claimed.status = "extracting"
    claimed.updated_at = datetime.now(timezone.utc) - timedelta(seconds=claim_age)
    await db.flush()
    await _upload(ctx, "b.pdf")

    if counts:
        with pytest.raises(ValueError, match="Daily upload limit reached"):
            await _upload(ctx, "c.pdf")
    else:
        assert (await _upload(ctx, "c.pdf"))["batch_total"] == 1
