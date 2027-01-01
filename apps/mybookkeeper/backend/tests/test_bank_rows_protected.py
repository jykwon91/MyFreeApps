"""The bank transaction is the record: no document or duplicate action loses it.

A bank-linked row (Plaid or bank CSV) is kept when its document is marked
reference-only, is filled rather than replaced by a better document, and hands
its bank identity, amount and date to the row a merge or "keep this one" keeps.
Each case then syncs the bank again and gets no new row. Bank money also keeps
counting when its row is folded into one still waiting on an email's word.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from collections.abc import Iterator
from contextlib import asynccontextmanager, contextmanager
from decimal import Decimal
from unittest.mock import patch

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.context import RequestContext
from app.models.documents.document import Document
from app.models.extraction.extraction import Extraction
from app.models.organization.organization import Organization
from app.models.properties.property import Property
from app.models.transactions.transaction import Transaction
from app.models.transactions.transaction_document import TransactionDocument
from app.models.user.user import User
from app.repositories import transaction_repo
from app.schemas.transactions.duplicate import DuplicateMergeFieldSource, DuplicateMergeOverrides
from app.services.documents import document_service
from app.services.extraction.dedup_resolution_service import resolve_and_link
from app.services.extraction.dedup_service import DedupDecision, evaluate_dedup
from app.services.transactions import duplicate_service, import_service
from tests.document_support import make_document
from tests.test_plaid_copy_reconciler import _bank, _batch, _connection, _live, _rows, _sync, _tenant

pytestmark = pytest.mark.asyncio

_BANK_DAY = _dt.date(2026, 11, 16)
_DOC_DAY = _dt.date(2026, 11, 12)


@contextmanager
def _committing(db: AsyncSession, module: object) -> Iterator[None]:
    @asynccontextmanager
    async def _uow():
        yield db
        await db.commit()

    with patch.object(module, "unit_of_work", _uow):
        yield


def _ctx(org: Organization, user: User) -> RequestContext:
    return RequestContext(organization_id=org.id, user_id=user.id, org_role="owner")


def _txn(org: Organization, user: User, **fields: object) -> Transaction:
    values: dict[str, object] = {
        "id": uuid.uuid4(), "organization_id": org.id, "user_id": user.id,
        "transaction_date": _DOC_DAY, "tax_year": 2026, "amount": Decimal("480.00"),
        "transaction_type": "expense", "category": "maintenance", "status": "approved",
        "vendor": "Sample Plumbing", "tax_relevant": True,
        "schedule_e_line": "line_7_cleaning_maintenance",
    }
    values.update(fields)
    return Transaction(**values)


async def _document(db: AsyncSession, org: Organization, user: User) -> tuple[Document, Extraction]:
    doc = make_document(org.id, user.id, status="completed")
    db.add(doc)
    await db.flush()
    extraction = Extraction(
        document_id=doc.id, organization_id=org.id, user_id=user.id, status="completed",
        raw_response={}, confidence="high", document_type="invoice", tokens_used=0,
    )
    db.add(extraction)
    await db.commit()
    return doc, extraction


async def _reload(db: AsyncSession, txn_id: uuid.UUID) -> Transaction:
    result = await db.execute(
        select(Transaction).where(Transaction.id == txn_id).execution_options(populate_existing=True),
    )
    return result.scalar_one()


class TestReferenceOnly:
    @pytest.mark.parametrize("source", ["plaid", "bank_csv"])
    async def test_a_bank_linked_row_is_kept_and_counted(
        self, db: AsyncSession, test_user: User, test_org: Organization, source: str,
    ) -> None:
        doc, extraction = await _document(db, test_org, test_user)
        linked = _txn(test_org, test_user, extraction_id=extraction.id, external_source=source, external_id="x1")
        paper = _txn(test_org, test_user, extraction_id=extraction.id)
        db.add_all([linked, paper])
        await db.commit()

        with _committing(db, document_service):
            result = await document_service.set_escrow_paid(_ctx(test_org, test_user), doc.id, True)

        assert result == {"is_escrow_paid": True, "transactions_removed": 1, "transactions_kept": 1}
        assert (await _reload(db, linked.id)).deleted_at is None
        assert (await _reload(db, paper.id)).deleted_at is not None

    async def test_a_resync_of_the_kept_row_adds_nothing(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        item, _ = await _connection(db, test_org, test_user)
        doc, extraction = await _document(db, test_org, test_user)
        await _sync(db, item, _batch([_bank("z1")]))
        row = (await _rows(db, test_org))[0]
        row.extraction_id = extraction.id
        await db.commit()

        with _committing(db, document_service):
            await document_service.set_escrow_paid(_ctx(test_org, test_user), doc.id, True)
        await _sync(db, item, _batch([_bank("z1")]))

        rows = await _rows(db, test_org)
        assert [r.id for r in rows] == [row.id]
        assert rows[0].deleted_at is None


class TestDedupReplace:
    async def _replace(
        self, db: AsyncSession, existing: Transaction, new: Transaction, document_id: uuid.UUID,
    ) -> Transaction | None:
        saved = await resolve_and_link(
            db, DedupDecision(action="replace", existing_transaction=existing, reason="better source"),
            new, document_id,
        )
        await db.commit()
        return saved

    async def test_a_bank_row_is_kept_with_only_its_empty_fields_filled(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        house = Property(
            id=uuid.uuid4(), organization_id=test_org.id, user_id=test_user.id,
            name="100 Example", address="100 Example",
        )
        db.add(house)
        bank = _txn(
            test_org, test_user, transaction_date=_BANK_DAY, amount=Decimal("500.00"),
            vendor="SAMPLE PLUMB 4411", category="uncategorized", tax_relevant=False,
            schedule_e_line=None, tags=["uncategorized"], external_source="plaid", external_id="p1",
        )
        db.add(bank)
        await db.commit()
        doc, _ = await _document(db, test_org, test_user)
        new = _txn(
            test_org, test_user, property_id=house.id, description="Invoice 12", tags=["maintenance"],
        )

        saved = await self._replace(db, bank, new, doc.id)

        assert saved is not None and saved.id == bank.id
        rows = await _rows(db, test_org)
        assert [r.id for r in rows] == [bank.id]
        kept = rows[0]
        assert kept.deleted_at is None
        assert (kept.external_source, kept.external_id) == ("plaid", "p1")
        assert (kept.amount, kept.transaction_date, kept.vendor) == (
            Decimal("500.00"), _BANK_DAY, "SAMPLE PLUMB 4411",
        )
        assert (kept.property_id, kept.description, kept.category) == (house.id, "Invoice 12", "maintenance")
        assert (kept.tax_relevant, kept.schedule_e_line) == (True, "line_7_cleaning_maintenance")
        links = (await db.execute(
            select(TransactionDocument.document_id).where(TransactionDocument.transaction_id == bank.id),
        )).scalars().all()
        assert links == [doc.id]

    async def test_what_the_bank_row_already_says_is_not_overwritten(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        bank = _txn(
            test_org, test_user, description="As filed", category="utilities",
            schedule_e_line="line_17_utilities", external_source="bank_csv", external_id="c1",
        )
        db.add(bank)
        await db.commit()
        doc, _ = await _document(db, test_org, test_user)

        await self._replace(db, bank, _txn(test_org, test_user, description="From the invoice"), doc.id)

        kept = await _reload(db, bank.id)
        assert (kept.description, kept.category) == ("As filed", "utilities")

    async def test_a_documents_expense_category_never_turns_bank_income_around(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        bank = _txn(
            test_org, test_user, transaction_type="income", category="uncategorized",
            tax_relevant=False, schedule_e_line=None, external_source="plaid", external_id="p2",
        )
        db.add(bank)
        await db.commit()
        doc, _ = await _document(db, test_org, test_user)

        await self._replace(db, bank, _txn(test_org, test_user), doc.id)

        kept = await _reload(db, bank.id)
        assert (kept.transaction_type, kept.category) == ("income", "uncategorized")

    async def test_two_items_of_one_document_matching_one_bank_row_link_it_once(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        bank = _txn(test_org, test_user, external_source="plaid", external_id="p3")
        db.add(bank)
        await db.commit()
        doc, _ = await _document(db, test_org, test_user)

        await self._replace(db, bank, _txn(test_org, test_user), doc.id)
        await self._replace(db, bank, _txn(test_org, test_user), doc.id)

        links = (await db.execute(
            select(TransactionDocument).where(TransactionDocument.transaction_id == bank.id),
        )).scalars().all()
        assert len(links) == 1

    async def test_a_resync_after_a_replace_adds_nothing(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        item, _ = await _connection(db, test_org, test_user)
        await _sync(db, item, _batch([_bank("z1")]))
        bank = (await _rows(db, test_org))[0]
        doc, _ = await _document(db, test_org, test_user)
        new = _txn(test_org, test_user, transaction_type="income", category="rental_revenue", schedule_e_line=None)

        await self._replace(db, bank, new, doc.id)
        await _sync(db, item, _batch([_bank("z1")]))

        assert [r.id for r in await _rows(db, test_org)] == [bank.id]


class TestWhatDedupMayNotFill:
    async def _bank_row(
        self, db: AsyncSession, org: Organization, user: User, **fields: object,
    ) -> Transaction:
        values: dict[str, object] = {
            "transaction_date": _BANK_DAY, "category": "uncategorized", "tax_relevant": False,
            "schedule_e_line": None, "external_source": "plaid", "external_id": "p9",
        }
        values.update(fields)
        bank = _txn(org, user, **values)
        db.add(bank)
        await db.commit()
        return bank

    async def test_a_second_vendors_invoice_for_the_same_amount_is_not_swallowed(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        house = Property(
            id=uuid.uuid4(), organization_id=test_org.id, user_id=test_user.id,
            name="100 Example", address="100 Example",
        )
        db.add(house)
        bank = await self._bank_row(db, test_org, test_user, vendor="CLEANCO 0001")
        doc, extraction = await _document(db, test_org, test_user)
        await resolve_and_link(
            db, DedupDecision(action="replace", existing_transaction=bank, reason="better source"),
            _txn(test_org, test_user, vendor="CleanCo", property_id=house.id), doc.id, extraction.id,
        )
        await db.commit()

        decision = await evaluate_dedup(
            db, test_org.id, "Lawn Pros", _dt.date(2026, 11, 14), Decimal("480.00"), None, house.id,
            new_document_type="invoice",
        )

        assert decision.action == "review"

    @pytest.mark.parametrize("direction", ["income", "transfer"])
    async def test_an_expense_document_matching_money_that_went_another_way_is_kept_apart(
        self, db: AsyncSession, test_user: User, test_org: Organization, direction: str,
    ) -> None:
        fields: dict[str, object] = {"transaction_type": direction}
        if direction == "transfer":
            account = (await _connection(db, test_org, test_user))[1]
            fields.update(category="transfer", account_id=account.id, transfer_to_account_id=None)
        bank = await self._bank_row(db, test_org, test_user, **fields)
        doc, _ = await _document(db, test_org, test_user)
        new = _txn(test_org, test_user, tags=["contract_work"])

        saved = await resolve_and_link(
            db, DedupDecision(action="replace", existing_transaction=bank, reason="better source"),
            new, doc.id,
        )
        await db.commit()

        assert saved is not None and saved.id == new.id
        assert (saved.status, saved.transaction_type) == ("needs_review", "expense")
        kept = await _reload(db, bank.id)
        assert (kept.transaction_type, kept.tags, kept.deleted_at) == (direction, bank.tags, None)

    @pytest.mark.parametrize("status", ["unverified", "needs_review"])
    async def test_a_document_still_to_be_checked_fills_nothing(
        self, db: AsyncSession, test_user: User, test_org: Organization, status: str,
    ) -> None:
        bank = await self._bank_row(db, test_org, test_user)
        doc, _ = await _document(db, test_org, test_user)
        new = _txn(test_org, test_user, status=status)

        saved = await resolve_and_link(
            db, DedupDecision(action="replace", existing_transaction=bank, reason="better source"),
            new, doc.id,
        )
        await db.commit()

        assert saved is not None and saved.id == new.id
        kept = await _reload(db, bank.id)
        assert (kept.category, kept.tax_relevant, kept.schedule_e_line) == ("uncategorized", False, None)

    async def test_reference_only_counts_a_bank_row_the_document_only_filled(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        bank = await self._bank_row(db, test_org, test_user)
        doc, extraction = await _document(db, test_org, test_user)
        await resolve_and_link(
            db, DedupDecision(action="replace", existing_transaction=bank, reason="better source"),
            _txn(test_org, test_user), doc.id, extraction.id,
        )
        await db.commit()

        with _committing(db, document_service):
            result = await document_service.set_escrow_paid(_ctx(test_org, test_user), doc.id, True)

        assert (result["transactions_removed"], result["transactions_kept"]) == (0, 1)


class TestMergeAndKeep:
    async def _pair(
        self, db: AsyncSession, org: Organization, user: User,
    ) -> tuple[object, uuid.UUID, Transaction, Transaction]:
        """A synced bank row, and a document's row for the same bill at another amount and date."""
        item, account = await _connection(db, org, user)
        await _sync(db, item, _batch([_bank("b1", "SAMPLE PLUMB 4411", amount="500.00", day=_BANK_DAY)]))
        bank = (await _rows(db, org))[0]
        paper = _txn(org, user, extraction_id=(await _document(db, org, user))[1].id)
        db.add(paper)
        await db.commit()
        return item, account.id, bank, paper

    async def _assert_paper_is_now_the_bank_row(
        self, db: AsyncSession, org: Organization, item: object,
        account_id: uuid.UUID, bank: Transaction, paper: Transaction,
    ) -> None:
        kept = await _reload(db, paper.id)
        assert (kept.external_source, kept.external_id, kept.account_id) == ("plaid", "b1", account_id)
        assert (kept.amount, kept.transaction_date) == (Decimal("500.00"), _BANK_DAY)
        assert kept.vendor == "Sample Plumbing"
        removed = await _reload(db, bank.id)
        assert removed.deleted_at is not None
        assert (removed.external_source, removed.external_id) == (None, None)

        await _sync(db, item, _batch([_bank("b1", "SAMPLE PLUMB 4411", amount="500.00", day=_BANK_DAY)]))

        rows = await _rows(db, org)
        assert sorted(r.id for r in rows) == sorted([bank.id, paper.id])
        assert [r.id for r in rows if r.deleted_at is None] == [paper.id]

    async def test_merge_into_the_document_row_carries_the_bank_record(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        item, account_id, bank, paper = await self._pair(db, test_org, test_user)
        # What the dialog sends by default: the document's side for both.
        overrides = DuplicateMergeOverrides(
            amount=DuplicateMergeFieldSource.a, transaction_date=DuplicateMergeFieldSource.a,
            vendor=DuplicateMergeFieldSource.a,
        )

        with _committing(db, duplicate_service):
            await duplicate_service.merge_transactions(
                _ctx(test_org, test_user), paper.id, bank.id, paper.id, overrides,
            )

        await self._assert_paper_is_now_the_bank_row(db, test_org, item, account_id, bank, paper)

    async def test_keeping_the_document_row_carries_the_bank_record(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        item, account_id, bank, paper = await self._pair(db, test_org, test_user)

        with _committing(db, duplicate_service):
            await duplicate_service.keep_transaction(_ctx(test_org, test_user), paper.id, [bank.id])

        await self._assert_paper_is_now_the_bank_row(db, test_org, item, account_id, bank, paper)

    async def test_a_merge_into_the_bank_row_keeps_the_banks_amount_and_date(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        _, _, bank, paper = await self._pair(db, test_org, test_user)
        overrides = DuplicateMergeOverrides(
            amount=DuplicateMergeFieldSource.a, transaction_date=DuplicateMergeFieldSource.a,
        )

        with _committing(db, duplicate_service):
            await duplicate_service.merge_transactions(
                _ctx(test_org, test_user), paper.id, bank.id, bank.id, overrides,
            )

        kept = await _reload(db, bank.id)
        assert (kept.external_id, kept.amount, kept.transaction_date) == ("b1", Decimal("500.00"), _BANK_DAY)

    async def test_a_tax_year_chosen_by_hand_survives_a_merge_across_new_year(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        bank = _txn(
            test_org, test_user, transaction_date=_dt.date(2026, 1, 2), tax_year=2025,
            external_source="plaid", external_id="y1",
        )
        paper = _txn(test_org, test_user, transaction_date=_dt.date(2025, 12, 30), tax_year=2025)
        db.add_all([bank, paper])
        await db.commit()
        overrides = DuplicateMergeOverrides(transaction_date=DuplicateMergeFieldSource.b)

        with _committing(db, duplicate_service):
            await duplicate_service.merge_transactions(
                _ctx(test_org, test_user), bank.id, paper.id, bank.id, overrides,
            )

        kept = await _reload(db, bank.id)
        assert (kept.transaction_date, kept.tax_year) == (_dt.date(2026, 1, 2), 2025)

    async def test_merging_uncategorized_money_in_stays_money_in(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        values: dict[str, object] = {
            "transaction_type": "income", "category": "uncategorized", "tax_relevant": False,
            "schedule_e_line": None,
        }
        bank = _txn(test_org, test_user, external_source="plaid", external_id="i1", **values)
        paper = _txn(test_org, test_user, **values)
        db.add_all([bank, paper])
        await db.commit()

        with _committing(db, duplicate_service):
            await duplicate_service.merge_transactions(
                _ctx(test_org, test_user), paper.id, bank.id, paper.id, DuplicateMergeOverrides(),
            )

        assert (await _reload(db, paper.id)).transaction_type == "income"

    async def test_keeping_a_bank_row_with_no_account_takes_the_removed_rows_account(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        _, account_id, bank, _ = await self._pair(db, test_org, test_user)
        imported = _txn(test_org, test_user, external_source="bank_csv", external_id="n1")
        db.add(imported)
        await db.commit()

        with _committing(db, duplicate_service):
            await duplicate_service.keep_transaction(_ctx(test_org, test_user), imported.id, [bank.id])

        assert (await _reload(db, imported.id)).account_id == account_id

    async def test_the_bank_withdrawing_a_payment_leaves_the_record_a_person_kept(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        item, _, bank, paper = await self._pair(db, test_org, test_user)
        with _committing(db, duplicate_service):
            await duplicate_service.keep_transaction(_ctx(test_org, test_user), paper.id, [bank.id])

        await _sync(db, item, _batch([], removed=["b1"]))

        kept = await _reload(db, paper.id)
        assert (kept.deleted_at, kept.external_id) == (None, None)

    async def test_reimporting_a_csv_after_keeping_the_document_row_adds_nothing(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        csv = (
            b"Details,Posting Date,Description,Amount,Type,Balance,Check or Slip #\n"
            b"DEBIT,11/16/2026,SAMPLE PLUMB,-500.00,ACH_DEBIT,1000.00,\n"
        )
        ctx = _ctx(test_org, test_user)
        with _committing(db, import_service):
            await import_service.import_bank_csv_file(ctx, csv, "c.csv", None)
        bank = (await _rows(db, test_org))[0]
        paper = _txn(test_org, test_user)
        db.add(paper)
        await db.commit()

        with _committing(db, duplicate_service):
            await duplicate_service.keep_transaction(ctx, paper.id, [bank.id])
        with _committing(db, import_service):
            result = await import_service.import_bank_csv_file(ctx, csv, "c.csv", None)

        assert (result.imported, result.skipped_duplicates) == (0, 1)
        assert (await _reload(db, paper.id)).external_source == "bank_csv"

    async def test_the_pair_list_says_which_side_the_bank_brought(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        _, _, bank, paper = await self._pair(db, test_org, test_user)
        paper.amount = Decimal("500.00")
        await db.commit()

        @asynccontextmanager
        async def _session():
            yield db

        with patch.object(duplicate_service, "AsyncSessionLocal", _session):
            pairs = await duplicate_service.get_duplicate_pairs(_ctx(test_org, test_user))

        sides = [pairs[0].transaction_a, pairs[0].transaction_b]
        assert {s.id: s.is_bank_linked for s in sides} == {bank.id: True, paper.id: False}


class TestBankMoneyStaysCounted:
    """A row read from an email is unverified until the bank or a person confirms it."""

    async def _held(self, db: AsyncSession, org: Organization, user: User, **fields: object) -> Transaction:
        held = _txn(org, user, **{"transaction_date": _BANK_DAY, "status": "unverified", **fields})
        db.add(held)
        await db.commit()
        return held

    async def _keep(self, db: AsyncSession, org: Organization, user: User, keep: Transaction) -> None:
        bank = next(r for r in await _rows(db, org) if r.external_id)
        assert bank.status == "approved"
        with _committing(db, duplicate_service):
            await duplicate_service.keep_transaction(_ctx(org, user), keep.id, [bank.id])

    @pytest.mark.parametrize("status", ["unverified", "needs_review"])
    @pytest.mark.parametrize("direction", ["income", "expense"])
    async def test_keeping_a_held_row_over_a_counted_bank_row_counts_it(
        self, db: AsyncSession, test_user: User, test_org: Organization, direction: str, status: str,
    ) -> None:
        item, _ = await _connection(db, test_org, test_user)
        amount = "-480.00" if direction == "income" else "480.00"
        await _sync(db, item, _batch([_bank("k1", "ACME 4411", amount=amount)]))
        fields: dict[str, object] = {"status": status}
        if direction == "income":
            fields.update(transaction_type="income", category="rental_revenue", schedule_e_line=None)
        held = await self._held(db, test_org, test_user, **fields)

        await self._keep(db, test_org, test_user, held)

        [row] = _live(await _rows(db, test_org))
        assert (row.id, row.external_id, row.status, row.applicant_id) == (held.id, "k1", "approved", None)

    async def test_keeping_a_held_row_files_it_under_the_tenant_the_bank_names(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        item, _ = await _connection(db, test_org, test_user)
        await _sync(db, item, _batch([_bank("k2")]))
        tenant = await _tenant(db, test_org, test_user)
        held = await self._held(
            db, test_org, test_user, amount=Decimal("123.45"), transaction_type="income",
            category="rental_revenue", schedule_e_line=None, payer_name="Alex Sample",
        )

        await self._keep(db, test_org, test_user, held)

        [row] = _live(await _rows(db, test_org))
        assert (row.id, row.status, row.applicant_id) == (held.id, "approved", tenant.id)

    async def test_keeping_a_held_row_over_another_document_leaves_it_held(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        held = await self._held(db, test_org, test_user)
        other = await self._held(db, test_org, test_user)

        with _committing(db, duplicate_service):
            await duplicate_service.keep_transaction(_ctx(test_org, test_user), held.id, [other.id])

        assert (await _reload(db, held.id)).status == "unverified"

    @pytest.mark.parametrize("email_first", [True, False])
    async def test_an_emailed_expense_the_bank_reports_counts(
        self, db: AsyncSession, test_user: User, test_org: Organization, email_first: bool,
    ) -> None:
        item, _ = await _connection(db, test_org, test_user)
        payment = _batch([_bank("e1", "SAMPLE PLUMBING LLC", amount="480.00")])
        if not email_first:
            await _sync(db, item, payment)
        held = await self._held(db, test_org, test_user, extraction_id=uuid.uuid4())

        await _sync(db, item, payment if email_first else _batch())

        [row] = _live(await _rows(db, test_org))
        assert (row.id, row.external_id, row.status) == (held.id, "e1", "approved")

    async def test_an_invoice_for_an_unverified_row_the_bank_paid_counts_it(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        linked = await self._held(db, test_org, test_user, external_source="plaid", external_id="f1")
        doc, _ = await _document(db, test_org, test_user)

        await resolve_and_link(
            db, DedupDecision(action="replace", existing_transaction=linked, reason="better source"),
            _txn(test_org, test_user), doc.id,
        )
        await db.commit()

        assert (await _reload(db, linked.id)).status == "approved"

    async def test_a_payment_sent_again_under_a_new_id_is_offered_as_a_duplicate_of_the_kept_row(
        self, db: AsyncSession, test_user: User, test_org: Organization,
    ) -> None:
        item, _ = await _connection(db, test_org, test_user)
        # Too unlike the kept row's vendor for the sync to pair them by itself.
        await _sync(db, item, _batch([_bank("r1", "SAMPLE PLUMB 4411", amount="480.00")]))
        paper = await self._held(db, test_org, test_user, status="approved", extraction_id=uuid.uuid4())
        await self._keep(db, test_org, test_user, paper)

        await _sync(db, item, _batch([_bank("r2", "SAMPLE PLUMB 4411", amount="480.00")], removed=["r1"]))

        again = next(r for r in _live(await _rows(db, test_org)) if r.external_id == "r2")
        pairs = await transaction_repo.find_duplicate_pairs(db, test_org.id)
        assert [{a.id, b.id} for a, b, _ in pairs] == [{paper.id, again.id}]
