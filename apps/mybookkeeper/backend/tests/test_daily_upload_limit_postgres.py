"""Uploads sent at the same time share one daily limit: each waits for the one before it to be counted.

Needs real row visibility between sessions, so it is skipped without ``MBK_TEST_POSTGRES_URL``.
"""
import asyncio
import io
import zipfile
from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from sqlalchemy import func, select

from app.core.config import settings
from app.core.context import worker_context
from app.models.documents.document import Document
from app.services.documents import document_upload_service
from tests.transaction_postgres_support import (
    POSTGRES_URL,
    Workspace,
    open_workspace,
    requires_postgres,
)

pytestmark = [requires_postgres, pytest.mark.asyncio]

_LIMIT = 4


@pytest_asyncio.fixture()
async def workspace(monkeypatch: pytest.MonkeyPatch) -> AsyncIterator[Workspace]:
    async with open_workspace(POSTGRES_URL or "") as ws:
        async with ws.sessions.begin() as db:
            # The workspace's own document would count as waiting to be read.
            for document in await db.scalars(select(Document).where(Document.user_id == ws.user_id)):
                document.status = "completed"
        monkeypatch.setattr(document_upload_service, "unit_of_work", ws.sessions.begin)
        monkeypatch.setattr(settings, "max_uploads_per_user_per_day", _LIMIT)
        yield ws


def _zip(batch: int, count: int) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as archive:
        for n in range(count):
            archive.writestr(f"{batch}-{n}.pdf", f"%PDF-1.4 {batch} {n}".encode())
    return buf.getvalue()


async def test_uploads_at_the_same_time_cannot_pass_the_limit_together(
    workspace: Workspace, monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Every upload is past the first check before any of them is saved."""
    uploads = 4
    all_stored = asyncio.Barrier(uploads)
    store = document_upload_service.upload_objects

    async def store_then_wait_for_the_others(*args: object) -> None:
        await store(*args)  # type: ignore[arg-type]
        await all_stored.wait()

    monkeypatch.setattr(document_upload_service, "upload_objects", store_then_wait_for_the_others)
    ctx = worker_context(workspace.org_id, workspace.user_id)

    results = await asyncio.gather(
        *(
            document_upload_service.accept_upload(
                ctx, content=_zip(batch, 2), filename=f"{batch}.zip", content_type="application/zip",
            )
            for batch in range(uploads)
        ),
        return_exceptions=True,
    )

    refused = [r for r in results if isinstance(r, BaseException)]
    assert [str(r) for r in refused] == ["Daily upload limit reached"] * 2
    async with workspace.sessions() as db:
        queued = await db.scalar(
            select(func.count()).select_from(Document).where(
                Document.user_id == workspace.user_id, Document.status == "processing",
            )
        )
    assert queued == _LIMIT
