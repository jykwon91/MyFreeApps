"""A dedup ``replace`` keeps a person's split and their filing.

``replace`` soft-deletes the old row and keeps the new one, so whatever the new
row doesn't take is lost. A split row has no property of its own (its shares
are its placement) and a person's filing is marked by ``filed_by_person_at``;
both belong to the person, so the replacement takes them over a property the
document guessed.
"""
import uuid
from datetime import date, datetime, timezone
from decimal import Decimal

from app.models.transactions.transaction import Transaction
from app.models.transactions.transaction_property_split import TransactionPropertySplit
from app.services.extraction.dedup_resolution_service import _copy_user_edits

FILED_AT = datetime(2026, 5, 1, tzinfo=timezone.utc)
ONE, TWO, THREE = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()


def _txn(**overrides: object) -> Transaction:
    base: dict[str, object] = {
        "transaction_date": date(2026, 5, 1), "tax_year": 2026, "amount": Decimal("100.00"),
        "transaction_type": "expense", "category": "maintenance", "status": "approved",
    }
    base.update(overrides)
    return Transaction(**base)


def _split_row(**overrides: object) -> Transaction:
    txn = _txn(filed_by_person_at=FILED_AT, transaction_scope="rental", **overrides)
    txn.property_splits = [
        TransactionPropertySplit(property_id=ONE, amount=Decimal("60.00")),
        TransactionPropertySplit(property_id=TWO, amount=Decimal("40.00")),
    ]
    return txn


def _shares_of(txn: Transaction) -> dict[uuid.UUID, Decimal]:
    return {share.property_id: share.amount for share in txn.property_splits}


class TestSplitCarriesOver:
    def test_the_replacement_takes_the_shares(self) -> None:
        old, new = _split_row(), _txn()

        _copy_user_edits(old, new)

        assert new.property_id is None
        assert _shares_of(new) == {ONE: Decimal("60.00"), TWO: Decimal("40.00")}

    def test_the_replacement_gets_its_own_share_rows(self) -> None:
        old, new = _split_row(), _txn()

        _copy_user_edits(old, new)

        assert {id(share) for share in new.property_splits}.isdisjoint({id(s) for s in old.property_splits})

    def test_shares_follow_the_replacements_amount(self) -> None:
        old, new = _split_row(), _txn(amount=Decimal("250.00"))

        _copy_user_edits(old, new)

        assert _shares_of(new) == {ONE: Decimal("150.00"), TWO: Decimal("100.00")}

    def test_the_split_outranks_a_property_the_document_named(self) -> None:
        old, new = _split_row(), _txn(property_id=THREE)

        _copy_user_edits(old, new)

        assert new.property_id is None
        assert _shares_of(new) == {ONE: Decimal("60.00"), TWO: Decimal("40.00")}

    def test_a_replacement_that_is_a_transfer_takes_no_split(self) -> None:
        old = _split_row()
        new = _txn(transaction_type="transfer", category="transfer")

        _copy_user_edits(old, new)

        assert new.property_splits == []


class TestFilingCarriesOver:
    def test_a_person_filed_row_stays_filed(self) -> None:
        old, new = _txn(filed_by_person_at=FILED_AT, property_id=ONE), _txn()

        _copy_user_edits(old, new)

        assert new.filed_by_person_at == FILED_AT
        assert new.property_id == ONE

    def test_a_row_nobody_filed_stays_unfiled(self) -> None:
        old, new = _txn(property_id=ONE), _txn()

        _copy_user_edits(old, new)

        assert new.filed_by_person_at is None

    def test_a_split_row_is_filed_by_its_person_after_the_replace(self) -> None:
        old, new = _split_row(), _txn()

        _copy_user_edits(old, new)

        assert new.filed_by_person_at == FILED_AT

    def test_an_unsplit_old_row_leaves_the_replacements_own_property_alone(self) -> None:
        old, new = _txn(property_id=ONE), _txn(property_id=THREE)

        _copy_user_edits(old, new)

        assert new.property_id == THREE
        assert new.property_splits == []
