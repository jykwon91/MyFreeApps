"""A year-end statement is checked against payouts already in the books, never against itself."""
import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.mappers.booking_statement_mapper import build_booking_statement_from_line_item
from app.models.documents.document import Document
from app.models.organization.organization import Organization
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.repositories import booking_statement_repo, reconciliation_repo
from app.services.transactions.booking_statement_recorder import record_booking_statement
from app.services.transactions.reconciliation_service import reconcile_year_end

LINE = {
    "res_code": "HM123", "check_in": "2025-03-01", "check_out": "2025-03-05",
    "platform": "airbnb", "booking_revenue": "500.00", "net_client_earnings": "400.00",
}


@pytest.fixture
async def document(db: AsyncSession, test_user: User, test_org: Organization) -> Document:
    row = Document(
        id=uuid.uuid4(), organization_id=test_org.id, user_id=test_user.id, file_name="year-end.pdf",
        file_type="pdf", source="upload", status="processing",
    )
    db.add(row)
    await db.flush()
    return row


async def _payout(db: AsyncSession, org: Organization, user: User, **line: str) -> Transaction:
    """A payout from a monthly statement: a transaction and its reservation."""
    txn = Transaction(
        id=uuid.uuid4(), organization_id=org.id, user_id=user.id, transaction_date=date(2025, 3, 6),
        tax_year=2025, amount=Decimal("400.00"), transaction_type="income", category="rental_revenue",
        status="approved", tax_relevant=True,
    )
    db.add(txn)
    await db.flush()
    statement = build_booking_statement_from_line_item(LINE | line, org.id, None, txn.id)
    assert statement is not None
    await record_booking_statement(db, statement)
    return txn


async def _reconcile(
    db: AsyncSession, document: Document, *lines: dict[str, str],
) -> tuple[list[str], str, Decimal]:
    items = await reconcile_year_end(
        list(lines) or [dict(LINE)], document.organization_id, document.user_id, document.id, uuid.uuid4(), db,
    )
    source = await reconciliation_repo.find_by_document(db, document.id)
    assert source is not None
    return [i.status for i in items], source.status, source.matched_amount


async def test_a_reservation_with_no_payout_is_missing_however_often_it_is_read(
    db: AsyncSession, document: Document,
) -> None:
    for _ in range(2):
        assert await _reconcile(db, document) == (["missing"], "unmatched", Decimal("0"))


async def test_a_reservation_with_a_payout_is_matched_however_often_it_is_read(
    db: AsyncSession, test_user: User, test_org: Organization, document: Document,
) -> None:
    await _payout(db, test_org, test_user)
    for _ in range(2):
        assert await _reconcile(db, document) == (["matched"], "matched", Decimal("400.00"))


async def test_a_different_payout_is_a_mismatch(
    db: AsyncSession, test_user: User, test_org: Organization, document: Document,
) -> None:
    await _payout(db, test_org, test_user, net_client_earnings="350.00")

    assert await _reconcile(db, document) == (["mismatch"], "partial", Decimal("350.00"))


async def test_a_reservation_listed_twice_counts_its_payout_once(
    db: AsyncSession, test_user: User, test_org: Organization, document: Document,
) -> None:
    await _payout(db, test_org, test_user)

    _, status, matched = await _reconcile(db, document, LINE, LINE)

    assert (status, matched) == ("partial", Decimal("400.00"))


async def test_a_deleted_payout_counts_as_missing(
    db: AsyncSession, test_user: User, test_org: Organization, document: Document,
) -> None:
    txn = await _payout(db, test_org, test_user)
    txn.deleted_at = datetime.now(timezone.utc)
    await db.flush()

    assert await _reconcile(db, document) == (["missing"], "unmatched", Decimal("0"))


async def test_a_payout_that_arrives_after_the_year_end_statement_is_tied_to_its_reservation(
    db: AsyncSession, test_user: User, test_org: Organization, document: Document,
) -> None:
    await _reconcile(db, document)
    txn = await _payout(db, test_org, test_user)

    saved = await booking_statement_repo.find_by_res_code(db, test_org.id, "HM123")
    assert saved is not None and saved.transaction_id == txn.id
    assert await _reconcile(db, document) == (["matched"], "matched", Decimal("400.00"))


async def test_a_second_copy_does_not_take_over_a_reservation_that_has_its_payout(
    db: AsyncSession, test_user: User, test_org: Organization,
) -> None:
    first = await _payout(db, test_org, test_user)
    await _payout(db, test_org, test_user, net_client_earnings="1.00")

    saved = await booking_statement_repo.find_by_res_code(db, test_org.id, "HM123")
    assert saved is not None and saved.transaction_id == first.id
    assert saved.net_client_earnings == Decimal("400.00")
