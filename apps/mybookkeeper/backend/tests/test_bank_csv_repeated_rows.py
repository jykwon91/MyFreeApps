"""Two identical lines on one statement are two payments, and the file still imports."""
from collections.abc import Iterator
from contextlib import asynccontextmanager
from unittest.mock import patch

import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.context import RequestContext
from app.models.organization.organization import Organization
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.schemas.transactions.imports import ImportResult
from app.services.transactions import import_service

HEADER = "Date,Description,Amount\n"
COFFEE = "01/05/2026,Coffee,-5.00\n"
LUNCH = "01/05/2026,Lunch,-9.00\n"


@pytest.fixture(autouse=True)
def _same_session(db: AsyncSession) -> Iterator[None]:
    @asynccontextmanager
    async def _uow():
        yield db
        await db.commit()

    with patch.object(import_service, "unit_of_work", _uow):
        yield


async def _import(org: Organization, user: User, *rows: str) -> ImportResult:
    ctx = RequestContext(organization_id=org.id, user_id=user.id, org_role="owner")
    return await import_service.import_bank_csv_file(
        ctx, (HEADER + "".join(rows)).encode(), "statement.csv", None,
    )


async def test_a_file_saved_by_excel_is_recognised_and_its_bad_rows_reported(
    test_user: User, test_org: Organization,
) -> None:
    """Excel puts a byte-order mark in front of the first header."""
    ctx = RequestContext(organization_id=test_org.id, user_id=test_user.id, org_role="owner")
    content = ("\ufeff" + HEADER + COFFEE + "01/06/2026,Shop,twenty\n").encode()

    result = await import_service.import_bank_csv_file(ctx, content, "statement.csv", None)

    assert (result.imported, result.unreadable_rows) == (1, 1)


async def _stored(db: AsyncSession) -> int:
    return await db.scalar(select(func.count()).select_from(Transaction)) or 0


async def test_both_identical_rows_are_imported_once_each(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    first = await _import(test_org, test_user, COFFEE, LUNCH, COFFEE)
    assert (first.imported, first.skipped_duplicates) == (3, 0)

    again = await _import(test_org, test_user, COFFEE, LUNCH, COFFEE)
    assert (again.imported, again.skipped_duplicates) == (0, 3)
    assert await _stored(db) == 3


async def test_a_later_statement_adds_only_the_row_it_has_extra(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    await _import(test_org, test_user, COFFEE)

    later = await _import(test_org, test_user, COFFEE, COFFEE)

    assert (later.imported, later.skipped_duplicates) == (1, 1)
    assert await _stored(db) == 2
