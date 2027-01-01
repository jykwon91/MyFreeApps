"""An admin's clean re-extract removes what the documents booked before reading them again.

On the real database, where deleting an extraction empties its transactions'
link to it; SQLite's tests don't. Skipped without ``MBK_TEST_POSTGRES_URL``.
"""
from collections.abc import AsyncIterator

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
