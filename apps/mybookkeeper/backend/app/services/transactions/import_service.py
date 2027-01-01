"""Bank CSV import business logic."""
import uuid

from app.core.bank_feed_sources import BANK_CSV_EXTERNAL_SOURCE
from app.core.context import RequestContext
from app.db.session import unit_of_work
from app.repositories.transactions import transaction_repo
from app.schemas.transactions.imports import ImportResult, TransactionPreview
from app.schemas.transactions.transaction import TransactionScope
from app.services.transactions.bank_csv_account_scope import dedupe_keys, scoped_external_id
from app.services.transactions.bank_csv_parser import detect_bank_format, parse_bank_csv
from app.services.transactions.reference_ownership import assert_references_owned
from app.services.transactions.scope_rules import assert_no_property_named

MAX_CSV_SIZE = 5 * 1024 * 1024  # 5 MB


def csv_too_large_message() -> str:
    """The rejection for a CSV over ``MAX_CSV_SIZE``."""
    return f"File too large (max {MAX_CSV_SIZE // (1024 * 1024)}MB)"


async def import_bank_csv_file(
    ctx: RequestContext,
    content_bytes: bytes,
    filename: str,
    property_id: uuid.UUID | None,
    account_id: uuid.UUID | None = None,
    transaction_scope: TransactionScope = "rental",
    spending_category_id: uuid.UUID | None = None,
) -> ImportResult:
    """Parse a bank CSV and import non-duplicate transactions.

    Returns:
        ImportResult with counts and preview of parsed transactions.

    Raises:
        ForeignReferenceError: If ``property_id`` or ``account_id`` is not the caller's.
        PersonalPropertyError: If a property is named for a personal import.
        ValueError: If file is too large, not a CSV, unrecognized format, or empty.
    """
    assert_no_property_named(transaction_scope=transaction_scope, property_id=property_id)
    if not filename.lower().endswith(".csv"):
        raise ValueError("File must be a CSV")

    if len(content_bytes) > MAX_CSV_SIZE:
        raise ValueError(csv_too_large_message())

    content = content_bytes.decode("utf-8-sig", errors="replace")
    fmt = detect_bank_format(content)
    if fmt == "unknown":
        raise ValueError("Could not detect bank CSV format")

    statement = parse_bank_csv(
        content, ctx.organization_id, ctx.user_id, property_id,
        transaction_scope=transaction_scope,
        spending_category_id=spending_category_id,
    )
    parsed = statement.transactions
    if not parsed:
        raise ValueError("No transactions found in CSV")

    # Every key that could mean "already imported", per row, before the row's
    # own key is replaced by the account-scoped one.
    row_keys = [dedupe_keys(account_id, t.external_id) if t.external_id else () for t in parsed]
    if account_id is not None:
        for txn in parsed:
            txn.account_id = account_id
            if txn.external_id:
                txn.external_id = scoped_external_id(account_id, txn.external_id)
    external_ids = [key for keys in row_keys for key in keys]
    imported = 0
    skipped = 0

    async with unit_of_work() as db:
        await assert_references_owned(
            db,
            organization_id=ctx.organization_id,
            user_id=ctx.user_id,
            fields={
                "property_id": property_id,
                "account_id": account_id,
                "spending_category_id": spending_category_id,
            },
        )
        existing_ids = await transaction_repo.get_existing_external_ids(
            db, ctx.organization_id, BANK_CSV_EXTERNAL_SOURCE, external_ids,
        )

        for txn, keys in zip(parsed, row_keys):
            if any(key in existing_ids for key in keys):
                skipped += 1
                continue
            await transaction_repo.create(db, txn)
            imported += 1

    preview = [
        TransactionPreview(
            date=str(t.transaction_date),
            vendor=t.vendor,
            amount=f"{t.amount:.2f}",
            transaction_type=t.transaction_type,
            category=t.category,
        )
        for t in parsed[:5]
    ]

    return ImportResult(
        imported=imported,
        skipped_duplicates=skipped,
        unreadable_rows=statement.unreadable_rows,
        format_detected=fmt,
        preview=preview,
    )
