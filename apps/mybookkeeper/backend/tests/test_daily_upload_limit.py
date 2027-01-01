"""The daily upload limit counts files still waiting to be read, for the person across all their organizations.

It used to count finished reads in one organization, so files queued faster than
they were read went past it, and each new organization started a fresh count.
"""
import uuid
from contextlib import asynccontextmanager

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.context import RequestContext, worker_context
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
