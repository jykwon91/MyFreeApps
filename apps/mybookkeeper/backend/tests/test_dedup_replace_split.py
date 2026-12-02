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

        _copy_user_edits(old, new, {})

        assert new.property_id is None
        assert _shares_of(new) == {ONE: Decimal("60.00"), TWO: Decimal("40.00")}

    def test_the_replacement_gets_its_own_share_rows(self) -> None:
        old, new = _split_row(), _txn()

        _copy_user_edits(old, new, {})

        assert {id(share) for share in new.property_splits}.isdisjoint({id(s) for s in old.property_splits})

    def test_shares_follow_the_replacements_amount(self) -> None:
        old, new = _split_row(), _txn(amount=Decimal("250.00"))

        _copy_user_edits(old, new, {})

        assert _shares_of(new) == {ONE: Decimal("150.00"), TWO: Decimal("100.00")}

    def test_the_split_outranks_a_property_the_document_named(self) -> None:
        old, new = _split_row(), _txn(property_id=THREE)

        _copy_user_edits(old, new, {})

        assert new.property_id is None
        assert _shares_of(new) == {ONE: Decimal("60.00"), TWO: Decimal("40.00")}

    def test_a_replacement_that_is_a_transfer_takes_no_split(self) -> None:
        old = _split_row()
        new = _txn(transaction_type="transfer", category="transfer")

        _copy_user_edits(old, new, {})

        assert new.property_splits == []


class TestFilingCarriesOver:
    def test_a_person_filed_row_stays_filed(self) -> None:
        old, new = _txn(filed_by_person_at=FILED_AT, property_id=ONE), _txn()

        _copy_user_edits(old, new, {})

        assert new.filed_by_person_at == FILED_AT
        assert new.property_id == ONE

    def test_a_row_nobody_filed_stays_unfiled(self) -> None:
        old, new = _txn(property_id=ONE), _txn()

        _copy_user_edits(old, new, {})

        assert new.filed_by_person_at is None

    def test_a_split_row_is_filed_by_its_person_after_the_replace(self) -> None:
        old, new = _split_row(), _txn()

        _copy_user_edits(old, new, {})

        assert new.filed_by_person_at == FILED_AT

    def test_an_unsplit_old_row_leaves_the_replacements_own_property_alone(self) -> None:
        old, new = _txn(property_id=ONE), _txn(property_id=THREE)

        _copy_user_edits(old, new, {})

        assert new.property_id == THREE
        assert new.property_splits == []


def _rule_split_row(**overrides: object) -> Transaction:
    """A split a payee rule made: placed, but not filed by a person."""
    txn = _split_row(**overrides)
    txn.filed_by_person_at = None
    return txn


class TestPlacementPrecedence:
    """A placement a person filed, then a split, then a single property, then none."""

    def test_a_rule_split_beats_a_property_the_document_named_and_is_not_filed(self) -> None:
        old, new = _rule_split_row(), _txn(property_id=THREE)

        _copy_user_edits(old, new, {})

        assert new.property_id is None
        assert _shares_of(new) == {ONE: Decimal("60.00"), TWO: Decimal("40.00")}
        assert new.filed_by_person_at is None

    def test_a_person_filed_single_property_beats_the_documents_and_stays_filed(self) -> None:
        old, new = _txn(filed_by_person_at=FILED_AT, property_id=ONE), _txn(property_id=THREE)

        _copy_user_edits(old, new, {})

        assert new.property_id == ONE
        assert new.filed_by_person_at == FILED_AT

    def test_a_person_filed_split_beats_the_documents_property_and_stays_filed(self) -> None:
        old, new = _split_row(), _txn(property_id=THREE)

        _copy_user_edits(old, new, {})

        assert new.property_id is None
        assert _shares_of(new) == {ONE: Decimal("60.00"), TWO: Decimal("40.00")}
        assert new.filed_by_person_at == FILED_AT

    def test_a_rule_filed_single_property_does_not_beat_the_documents(self) -> None:
        old, new = _txn(property_id=ONE), _txn(property_id=THREE)

        _copy_user_edits(old, new, {})

        assert new.property_id == THREE
        assert new.filed_by_person_at is None

    def test_a_property_is_taken_when_the_document_named_none_and_stays_unfiled(self) -> None:
        old, new = _txn(property_id=ONE), _txn()

        _copy_user_edits(old, new, {})

        assert new.property_id == ONE
        assert new.filed_by_person_at is None

    def test_a_person_filed_row_with_no_placement_keeps_the_documents_property_and_its_filing(self) -> None:
        # The mark stays on the replacement because the person filed something about the row (here, nothing
        # differs from the document); the property is the document's because the person placed none.
        old, new = _txn(filed_by_person_at=FILED_AT), _txn(property_id=THREE)

        _copy_user_edits(old, new, {})

        assert new.property_id == THREE
        assert new.filed_by_person_at == FILED_AT

    def test_the_later_filing_wins_when_both_copies_were_filed(self) -> None:
        later = datetime(2026, 6, 1, tzinfo=timezone.utc)
        old, new = _txn(filed_by_person_at=FILED_AT), _txn(filed_by_person_at=later)

        _copy_user_edits(old, new, {})

        assert new.filed_by_person_at == later

    def test_a_person_filed_row_with_no_placement_on_either_stays_filed(self) -> None:
        old, new = _txn(filed_by_person_at=FILED_AT), _txn()

        _copy_user_edits(old, new, {})

        assert new.filed_by_person_at == FILED_AT


class TestPersonFilingBeatsTheDocumentsGuess:
    def test_a_person_filed_category_beats_the_documents(self) -> None:
        old = _txn(filed_by_person_at=FILED_AT, category="utilities", sub_category="water", schedule_e_line="line_17_utilities")
        new = _txn(category="maintenance", schedule_e_line="line_7_cleaning_maintenance")

        _copy_user_edits(old, new, {})

        assert new.category == "utilities"
        assert new.sub_category == "water"
        assert new.schedule_e_line == "line_17_utilities"

    def test_the_type_follows_a_category_the_person_filed(self) -> None:
        old = _txn(filed_by_person_at=FILED_AT, category="rental_revenue", transaction_type="income")
        new = _txn(category="maintenance", transaction_type="expense")

        _copy_user_edits(old, new, {})

        assert new.category == "rental_revenue"
        assert new.transaction_type == "income"

    def test_a_category_nobody_filed_only_fills_a_gap(self) -> None:
        old = _txn(category="utilities", sub_category="water", schedule_e_line="line_17_utilities")
        new = _txn(category="maintenance", schedule_e_line="line_7_cleaning_maintenance")

        _copy_user_edits(old, new, {})

        assert new.category == "maintenance"
        assert new.sub_category is None
        assert new.schedule_e_line == "line_7_cleaning_maintenance"

    def test_the_documents_line_follows_a_category_the_person_filed(self) -> None:
        old = _txn(filed_by_person_at=FILED_AT, category="security_deposit", transaction_type="income")
        new = _txn(category="utilities", sub_category="water", schedule_e_line="line_17_utilities")

        _copy_user_edits(old, new, {})

        assert (new.category, new.transaction_type) == ("security_deposit", "income")
        assert new.schedule_e_line is None
        assert new.sub_category is None

    def test_the_new_category_brings_its_default_line_when_the_person_set_none(self) -> None:
        old = _txn(filed_by_person_at=FILED_AT, category="mortgage_interest")
        new = _txn(category="utilities", schedule_e_line="line_17_utilities")

        _copy_user_edits(old, new, {})

        assert new.category == "mortgage_interest"
        assert new.schedule_e_line == "line_12_mortgage_interest"

    def test_a_line_on_the_document_row_never_survives_a_category_the_person_filed(self) -> None:
        # A document's line is never anyone's choice, however far from its category's default.
        for person_category, person_type, document_line, expected in (
            ("security_deposit", "income", "line_14_repairs", None),
            ("supplies", "expense", "line_19_other", None),
            ("meals", "expense", "line_7_cleaning_maintenance", None),
            ("mortgage_interest", "expense", "line_19_other", "line_12_mortgage_interest"),
        ):
            old = _txn(filed_by_person_at=FILED_AT, category=person_category, transaction_type=person_type)
            new = _txn(category="maintenance", schedule_e_line=document_line)

            _copy_user_edits(old, new, {})

            assert new.schedule_e_line == expected, person_category

    def test_the_persons_own_line_wins_even_when_it_is_not_the_categorys_default(self) -> None:
        old = _txn(filed_by_person_at=FILED_AT, category="supplies", schedule_e_line="line_19_other")
        new = _txn(category="maintenance", schedule_e_line="line_14_repairs")

        _copy_user_edits(old, new, {})

        assert (new.category, new.schedule_e_line) == ("supplies", "line_19_other")

    def test_the_persons_tax_relevance_comes_with_the_category_they_filed(self) -> None:
        # The document's flag was read for the category the person replaced. An edit
        # re-derives the flag, so the old row's False is the person's or its category's.
        old = _txn(filed_by_person_at=FILED_AT, category="contract_work", tax_relevant=False)
        new = _txn(category="maintenance", schedule_e_line="line_7_cleaning_maintenance", tax_relevant=True)

        _copy_user_edits(old, new, {})

        assert (new.category, new.schedule_e_line, new.tax_relevant) == ("contract_work", "line_14_repairs", False)

    def test_tax_relevance_stays_with_a_category_that_does_not_move(self) -> None:
        old = _txn(filed_by_person_at=FILED_AT, category="maintenance", tax_relevant=False)
        new = _txn(category="maintenance", tax_relevant=True)

        _copy_user_edits(old, new, {})

        assert new.tax_relevant is True

    def test_the_person_filed_sub_category_and_line_win_over_the_documents(self) -> None:
        old = _txn(
            filed_by_person_at=FILED_AT, category="utilities", sub_category="water", schedule_e_line="line_19_other",
        )
        new = _txn(category="maintenance", schedule_e_line="line_7_cleaning_maintenance")

        _copy_user_edits(old, new, {})

        assert (new.category, new.sub_category, new.schedule_e_line) == ("utilities", "water", "line_19_other")

    def test_a_person_filed_row_the_person_never_categorized_keeps_the_documents_category(self) -> None:
        old = _txn(filed_by_person_at=FILED_AT, category="uncategorized", schedule_e_line="line_14_repairs")
        new = _txn(category="maintenance")

        _copy_user_edits(old, new, {})

        assert new.category == "maintenance"
        assert new.schedule_e_line is None


class TestAnUncategorizedDocumentTakesTheOldCategory:
    def test_the_type_follows_the_category_it_takes(self) -> None:
        old = _txn(category="rental_revenue", transaction_type="income")
        new = _txn(category="uncategorized", transaction_type="expense")

        _copy_user_edits(old, new, {})

        assert (new.category, new.transaction_type) == ("rental_revenue", "income")

    def test_a_person_filed_old_row_fills_the_gap_the_same_way(self) -> None:
        old = _txn(filed_by_person_at=FILED_AT, category="rental_revenue", transaction_type="income")
        new = _txn(category="uncategorized", transaction_type="expense")

        _copy_user_edits(old, new, {})

        assert (new.category, new.transaction_type) == ("rental_revenue", "income")

    def test_tax_relevance_follows_the_category_it_takes(self) -> None:
        old = _txn(category="maintenance", tax_relevant=True)
        new = _txn(category="uncategorized", tax_relevant=False)

        _copy_user_edits(old, new, {})

        assert (new.category, new.tax_relevant) == ("maintenance", True)

    def test_the_documents_own_line_is_kept(self) -> None:
        old = _txn(category="utilities", sub_category="water", schedule_e_line="line_17_utilities")
        new = _txn(category="uncategorized", schedule_e_line="line_19_other")

        _copy_user_edits(old, new, {})

        assert (new.category, new.schedule_e_line) == ("utilities", "line_19_other")

    def test_the_documents_own_sub_category_is_kept(self) -> None:
        old = _txn(category="utilities", sub_category="water")
        new = _txn(category="uncategorized", sub_category="gas")

        _copy_user_edits(old, new, {})

        assert (new.category, new.sub_category) == ("utilities", "gas")

    def test_the_old_line_and_sub_category_fill_what_the_document_left_empty(self) -> None:
        old = _txn(category="utilities", sub_category="water", schedule_e_line="line_17_utilities")
        new = _txn(category="uncategorized")

        _copy_user_edits(old, new, {})

        assert (new.category, new.sub_category, new.schedule_e_line) == ("utilities", "water", "line_17_utilities")

    def test_a_sub_category_does_not_cross_categories(self) -> None:
        old = _txn(category="utilities", sub_category="water", schedule_e_line="line_17_utilities")
        new = _txn(category="maintenance")

        _copy_user_edits(old, new, {})

        assert (new.category, new.sub_category, new.schedule_e_line) == ("maintenance", None, None)

    def test_a_transfer_category_is_never_copied_onto_a_row_that_is_not_a_transfer(self) -> None:
        # A transfer needs the transfer type and its accounts too, which a category copy cannot give.
        old = _txn(category="transfer", transaction_type="transfer")
        new = _txn(category="uncategorized", transaction_type="expense")

        _copy_user_edits(old, new, {})

        assert (new.category, new.transaction_type) == ("uncategorized", "expense")

    def test_a_person_filed_transfer_does_not_override_a_categorized_document(self) -> None:
        old = _txn(filed_by_person_at=FILED_AT, category="transfer", transaction_type="transfer")
        new = _txn(category="maintenance", transaction_type="expense")

        _copy_user_edits(old, new, {})

        assert (new.category, new.transaction_type) == ("maintenance", "expense")


class TestSplitThatCannotFollowTheNewAmount:
    def test_the_split_is_dropped_and_the_row_goes_to_review(self) -> None:
        old, new = _split_row(), _txn(amount=Decimal("0.01"))

        _copy_user_edits(old, new, {})

        assert new.property_splits == []
        assert new.property_id is None
        assert new.status == "needs_review"
        assert "property" in (new.review_fields or [])
