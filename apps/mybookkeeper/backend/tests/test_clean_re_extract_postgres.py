"""An admin's clean re-extract removes what the documents booked before reading them again.

On the real database, where deleting an extraction empties its transactions'
link to it; SQLite's tests don't. Skipped without ``MBK_TEST_POSTGRES_URL``.
"""
from collections.abc import AsyncIterator
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest
import pytest_asyncio
from sqlalchemy import select

from app.models.documents.document import Document
from app.models.extraction.extraction import Extraction
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.schemas.system.admin import CleanReExtractResponse
from app.services.system import admin_service
from tests.transaction_postgres_support import (
    POSTGRES_URL,
    Workspace,
    a_transaction,
    open_workspace,
    requires_postgres,
)

pytestmark = [requires_postgres, pytest.mark.asyncio]


@pytest_asyncio.fixture()
async def workspace(monkeypatch: pytest.MonkeyPatch) -> AsyncIterator[Workspace]:
    async with open_workspace(POSTGRES_URL or "") as ws:
        monkeypatch.setattr(admin_service, "unit_of_work", ws.sessions.begin)
        async with ws.sessions.begin() as db:
            extraction = await db.get_one(Extraction, ws.extraction_id)
            document = await db.get_one(Document, extraction.document_id)
            document.document_type = "invoice"
            document.status = "completed"
            document.file_storage_key = "centerpoint-aug"
            last_year = a_transaction(ws, property_id=ws.old_house)
            last_year.tax_year = 2025
            db.add_all([last_year, a_transaction(ws, property_id=ws.new_house)])
        yield ws


async def _re_extract(ws: Workspace, tax_year: int | None) -> CleanReExtractResponse:
    return await admin_service.clean_re_extract(ws.org_id, "invoice", tax_year, User(id=ws.user_id))


async def _transactions_left(ws: Workspace) -> int:
    async with ws.sessions() as db:
        return len((await db.scalars(select(Transaction.id).where(Transaction.organization_id == ws.org_id))).all())


@pytest.mark.parametrize("tax_year", [None, 2026])
async def test_nothing_the_document_booked_is_left_to_be_booked_twice(
    workspace: Workspace, tax_year: int | None,
) -> None:
    """The document is read whole again, so its rows of another year go as well."""
    result = await _re_extract(workspace, tax_year)

    assert (result.transactions_deleted, result.extractions_deleted, result.documents_reset) == (2, 1, 1)
    assert await _transactions_left(workspace) == 0


async def test_a_document_with_nothing_in_the_year_is_left_alone(workspace: Workspace) -> None:
    result = await _re_extract(workspace, 2020)

    assert (result.documents_found, result.transactions_deleted, result.documents_reset) == (0, 0, 0)
    assert await _transactions_left(workspace) == 2


# A time is given as how long after the test starts it is.
@pytest.mark.parametrize("change", [
    {"amount": Decimal("99.00"), "updated_at": timedelta(hours=1)},
    {"filed_by_person_at": timedelta(0)},
    {"is_manual": True},
    {"duplicate_reviewed_at": timedelta(0)},
    {"reconciled": True},
    {"external_source": "plaid", "external_id": "bank-payment"},
    {"deleted_at": timedelta(0)},
], ids=lambda change: next(iter(change)))
async def test_a_document_keeps_everything_once_one_of_its_rows_was_changed(
    workspace: Workspace, change: dict[str, object],
) -> None:
    """A person's edit or a bank match isn't in the document, so reading it again can't bring it back."""
    now = datetime.now(timezone.utc)
    async with workspace.sessions.begin() as db:
        row = (await db.scalars(select(Transaction).where(Transaction.organization_id == workspace.org_id))).first()
        assert row is not None
        for column, value in change.items():
            setattr(row, column, now + value if isinstance(value, timedelta) else value)

    result = await _re_extract(workspace, None)

    assert await _transactions_left(workspace) == 2
    assert (result.transactions_deleted, result.extractions_deleted, result.documents_reset) == (0, 0, 0)
    assert (result.documents_found, result.documents_left_alone) == (1, 1)
    async with workspace.sessions() as db:
        extraction = await db.get_one(Extraction, workspace.extraction_id)
        assert (await db.get_one(Document, extraction.document_id)).status == "completed"


@pytest.mark.parametrize("state", [{"file_storage_key": None}, {"status": "extracting"}], ids=["no file", "being read"])
async def test_a_document_that_cannot_be_read_again_now_keeps_what_it_booked(
    workspace: Workspace, state: dict[str, str | None],
) -> None:
    async with workspace.sessions.begin() as db:
        extraction = await db.get_one(Extraction, workspace.extraction_id)
        document = await db.get_one(Document, extraction.document_id)
        for column, value in state.items():
            setattr(document, column, value)

    result = await _re_extract(workspace, None)

    assert await _transactions_left(workspace) == 2
    assert (result.documents_left_alone, result.transactions_deleted, result.documents_reset) == (1, 0, 0)


async def test_one_changed_document_does_not_hold_back_the_others(workspace: Workspace) -> None:
    other = Document(
        organization_id=workspace.org_id, user_id=workspace.user_id, file_name="centerpoint-sep.pdf",
        document_type="invoice", status="completed", file_storage_key="centerpoint-sep",
    )
    async with workspace.sessions.begin() as db:
        db.add(other)
        await db.flush()
        reading = Extraction(document_id=other.id, organization_id=workspace.org_id, user_id=workspace.user_id)
        db.add(reading)
        await db.flush()
        edited = a_transaction(workspace, property_id=workspace.old_house)
        edited.extraction_id = reading.id
        edited.filed_by_person_at = datetime.now(timezone.utc)
        db.add(edited)

    result = await _re_extract(workspace, None)

    assert (result.documents_found, result.documents_reset, result.documents_left_alone) == (2, 1, 1)
    async with workspace.sessions() as db:
        left = (await db.scalars(select(Transaction).where(Transaction.organization_id == workspace.org_id))).all()
        assert [t.id for t in left] == [edited.id]
