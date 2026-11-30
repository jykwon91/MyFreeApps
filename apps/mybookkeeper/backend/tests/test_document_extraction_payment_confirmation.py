"""Uploaded payment confirmations: skipped when there is no charge, held for review when there is one.

``payment_confirmation`` is not in ``chk_ext_doc_type``, which the test database
enforces, so writing it to an extraction row fails these tests as it did live.
"""
from __future__ import annotations

import re
import uuid
from datetime import datetime, timedelta
from decimal import Decimal

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.document_constants import HELD_CONFIRMATION_REVIEW_REASON, VALID_STORED_DOCUMENT_TYPES
from app.models.documents.document import Document
from app.models.extraction.extraction import Extraction
from app.models.system.usage_log import UsageLog
from app.models.transactions.transaction import Transaction
from app.models.transactions.transaction_document import TransactionDocument
from app.services.extraction.dedup_service import DedupDecision, evaluate_dedup
from tests.document_extraction_support import CREATE, add_document, process_with_reading
from tests.document_support import single_invoice_extraction


def _confirmation_item(**overrides: object) -> dict:
    item = {
        "vendor": "Example Payments",
        "date": "2025-06-15",
        "amount": None,
        "description": "Your payment was received",
        "tags": ["uncategorized"],
        "category": "uncategorized",
        "confidence": "high",
        "document_type": "payment_confirmation",
    }
    return item | overrides


def _reading(*items: dict) -> dict:
    return {"data": list(items), "tokens": 500}


async def _all(db: AsyncSession, model: type) -> list:
    return list((await db.execute(select(model))).scalars().all())


async def _document(db: AsyncSession, doc_id) -> Document:
    return (
        await db.execute(
            select(Document).where(Document.id == doc_id).execution_options(populate_existing=True),
        )
    ).scalar_one()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "overrides",
    [
        {"amount": None},
        {"amount": "0.00"},
        {"amount": "75.00", "date": None},
        {"amount": "not a number"},
    ],
    ids=["no-amount", "zero-amount", "no-date", "unreadable-amount"],
)
async def test_a_confirmation_with_no_recordable_charge_is_skipped(db: AsyncSession, overrides: dict) -> None:
    doc, _ = await add_document(db, "extracting")

    await process_with_reading(db, doc.id, extraction=_reading(_confirmation_item(**overrides)))

    saved = await _document(db, doc.id)
    assert (saved.status, saved.document_type) == ("skipped", "payment_confirmation")
    assert await _all(db, Transaction) == []
    (record,) = await _all(db, Extraction)
    assert record.document_type == "other"
    assert record.raw_response["data"][0]["document_type"] == "payment_confirmation"
    assert len(await _all(db, UsageLog)) == 1


@pytest.mark.asyncio
async def test_a_confirmation_labelled_only_at_the_top_level_is_skipped(db: AsyncSession) -> None:
    doc, _ = await add_document(db, "extracting")
    item = _confirmation_item()
    del item["document_type"]

    await process_with_reading(db, doc.id, extraction=_reading(item) | {"document_type": "payment_confirmation"})

    assert (await _document(db, doc.id)).status == "skipped"
    assert await _all(db, Transaction) == []


@pytest.mark.asyncio
async def test_a_confirmation_with_a_charge_is_held_for_review(db: AsyncSession) -> None:
    doc, _ = await add_document(db, "extracting")

    await process_with_reading(db, doc.id, extraction=_reading(_confirmation_item(amount="75.00")))

    saved = await _document(db, doc.id)
    assert (saved.status, saved.document_type) == ("completed", "invoice")
    (txn,) = await _all(db, Transaction)
    assert (txn.amount, txn.status) == (Decimal("75.00"), "needs_review")
    assert HELD_CONFIRMATION_REVIEW_REASON in txn.review_reason
    assert "category" in txn.review_fields
    (record,) = await _all(db, Extraction)
    assert record.document_type == "other"


@pytest.mark.asyncio
async def test_holding_a_confirmation_keeps_why_it_already_needed_review(db: AsyncSession) -> None:
    doc, _ = await add_document(db, "extracting")
    item = _confirmation_item(amount="75.00", tags=["utilities"], category="utilities")

    await process_with_reading(db, doc.id, extraction=_reading(item))

    (txn,) = await _all(db, Transaction)
    assert txn.review_reason == f"No property assigned — please assign a property | {HELD_CONFIRMATION_REVIEW_REASON}"
    assert txn.review_fields == ["property_id", "category"]


@pytest.mark.asyncio
async def test_a_bill_arriving_after_a_held_confirmation_outranks_it(db: AsyncSession) -> None:
    doc, ctx = await add_document(db, "extracting")
    await process_with_reading(db, doc.id, extraction=_reading(_confirmation_item(amount="75.00")))
    (held,) = await _all(db, Transaction)
    later = held.transaction_date + timedelta(days=2)

    decision = await evaluate_dedup(
        db, ctx.organization_id, "Another Vendor Name", datetime.combine(later, datetime.min.time()),
        Decimal("75.00"), None, uuid.uuid4(), new_document_type="invoice",
    )

    assert (decision.action, decision.existing_transaction.id) == ("replace", held.id)


@pytest.mark.asyncio
async def test_a_held_confirmation_never_replaces_a_recorded_transaction(db: AsyncSession) -> None:
    first, ctx = await add_document(db, "extracting")
    await process_with_reading(db, first.id)
    (recorded,) = await _all(db, Transaction)
    second, _ = await add_document(db, "extracting", owner=ctx)
    replace = DedupDecision(action="replace", existing_transaction=recorded, reason="better source")

    await process_with_reading(
        db, second.id, extraction=_reading(_confirmation_item(amount="250.00")), decisions=(replace,),
    )

    (kept,) = await _all(db, Transaction)
    await db.refresh(kept)
    assert (kept.id, kept.vendor, kept.deleted_at) == (recorded.id, "ABC Plumbing", None)
    assert (await _document(db, second.id)).status == "completed"
    links = {(link.document_id, link.link_type) for link in await _all(db, TransactionDocument)}
    assert (second.id, "corroborating") in links


@pytest.mark.asyncio
async def test_an_empty_confirmation_beside_an_invoice_adds_only_the_invoice(db: AsyncSession) -> None:
    doc, _ = await add_document(db, "extracting")
    invoice = single_invoice_extraction()["data"][0]

    await process_with_reading(
        db, doc.id, extraction=_reading(_confirmation_item(), invoice), decisions=(CREATE,),
    )

    saved = await _document(db, doc.id)
    assert (saved.status, saved.document_type) == ("completed", "invoice")
    (txn,) = await _all(db, Transaction)
    assert txn.vendor == "ABC Plumbing"
    assert len(await _all(db, Document)) == 1
    (record,) = await _all(db, Extraction)
    assert record.document_type == "invoice"


@pytest.mark.asyncio
async def test_an_unknown_document_type_is_stored_as_other(db: AsyncSession) -> None:
    doc, _ = await add_document(db, "extracting")
    reading = single_invoice_extraction()
    reading["data"][0]["document_type"] = "something_new"

    await process_with_reading(db, doc.id, extraction=reading)

    (record,) = await _all(db, Extraction)
    assert record.document_type == "other"
    assert len(await _all(db, Transaction)) == 1


def test_the_shared_type_list_matches_the_database_constraint() -> None:
    (constraint,) = [c for c in Extraction.__table__.constraints if c.name == "chk_ext_doc_type"]

    assert set(re.findall(r"'([^']+)'", str(constraint.sqltext))) == VALID_STORED_DOCUMENT_TYPES
