"""What the upload worker writes to the admin health events when a read fails.

A database error's own text holds the rejected row (``DETAIL:  Key (...)``) and
the bound parameters, and the events are stored and shown on System Health, so
only the error's summary goes in.
"""
import sqlite3
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.upload_processor_constants import UPLOAD_SAVE_FAILED_MESSAGE
from app.models.documents.document import Document
from app.models.organization.organization import Organization
from app.models.user.user import User
from app.workers import upload_processor_worker as worker

_ROW_VALUE = "dana.probe@example.test"


@pytest.fixture()
def record_event() -> Iterator[AsyncMock]:
    recorder = AsyncMock()
    with patch.object(worker, "record_event", recorder):
        yield recorder


@pytest.fixture()
def bound_db(db: AsyncSession) -> Iterator[None]:
    @asynccontextmanager
    async def _session() -> AsyncIterator[AsyncSession]:
        yield db

    with patch.object(worker, "AsyncSessionLocal", _session):
        yield


async def _failed_read(
    db: AsyncSession, user: User, org: Organization, error: Exception,
) -> Document:
    doc = Document(
        organization_id=org.id, user_id=user.id, file_name="invoice.pdf", file_type="pdf",
        status="processing", retry_count=0,
    )
    db.add(doc)
    await db.commit()
    with patch.object(worker, "process_document", AsyncMock(side_effect=error)):
        assert await worker.process_one_for_user(user.id) is True
    await db.refresh(doc)
    return doc


@pytest.mark.usefixtures("bound_db")
class TestUploadFailureEvents:
    async def test_a_database_error_is_recorded_without_its_row_values(
        self, db: AsyncSession, test_user: User, test_org: Organization, record_event: AsyncMock,
    ) -> None:
        error = IntegrityError(
            "INSERT INTO vendors (email) VALUES (?)",
            (_ROW_VALUE,),
            sqlite3.IntegrityError(f"UNIQUE constraint failed: Key (email)=({_ROW_VALUE})"),
        )

        doc = await _failed_read(db, test_user, test_org, error)

        assert doc.error_message == UPLOAD_SAVE_FAILED_MESSAGE
        _org_id, _event_type, _severity, message, data = record_event.await_args.args
        assert _ROW_VALUE not in message
        assert _ROW_VALUE not in repr(data)
        assert "IntegrityError [database message withheld]" in message
        assert "[database message withheld]" in data["exception_detail"]
        assert data["exception_type"] == "IntegrityError"

    async def test_an_app_error_raised_from_a_database_error_does_not_repeat_it(
        self, db: AsyncSession, test_user: User, test_org: Organization, record_event: AsyncMock,
    ) -> None:
        cause = IntegrityError(
            "INSERT INTO vendors (email) VALUES (?)",
            (_ROW_VALUE,),
            sqlite3.IntegrityError(f"UNIQUE constraint failed: Key (email)=({_ROW_VALUE})"),
        )
        error = RuntimeError(f"Saving the vendor failed: {cause}")
        error.__cause__ = cause

        await _failed_read(db, test_user, test_org, error)

        _org_id, _event_type, _severity, message, data = record_event.await_args.args
        assert _ROW_VALUE not in message
        assert _ROW_VALUE not in repr(data)
        assert "Saving the vendor failed: " in data["exception_detail"]

    async def test_any_other_error_keeps_its_message(
        self, db: AsyncSession, test_user: User, test_org: Organization, record_event: AsyncMock,
    ) -> None:
        await _failed_read(db, test_user, test_org, RuntimeError("the model returned nothing"))

        _org_id, _event_type, _severity, message, data = record_event.await_args.args
        assert message.endswith("RuntimeError: the model returned nothing")
        assert data["exception_detail"] == "the model returned nothing"
