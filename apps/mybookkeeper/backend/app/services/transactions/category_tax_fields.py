"""How a row's tax fields follow the category it is filed under.

``tax_relevant`` and ``schedule_e_line`` are derived from the category, the
scope and the property (``core.category_tax_derivation``), not independent
facts. A bank row arrives ``uncategorized``: not tax-relevant, no line. Whoever
files it under a real category, a person in the editor or a payee rule, must
bring both fields along, or an approved expense silently drops out of the
Schedule E totals, which sum only tax-relevant rows that have a line. A writer
that changes a category or scope calls ``refile_tax_fields``.

A row that ends up with other rows' fields (a merge, "keep this one", a dedup
replace) settles ``tax_relevant`` from the votes of the rows whose value
applies (``tax_vote``, ``settle_tax_relevant``), taken before anything
changes, and takes a carried line with ``carry_schedule_e_line``.

Transfers and personal rows are forced off afterwards by
``row_invariants.enforce_row_invariants``; the derivation agrees with that, so
the two never fight.
"""
import uuid
from collections.abc import Collection, Iterable, Mapping

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.category_tax_derivation import (
    carried_schedule_e_line,
    schedule_e_line_after_category_change,
    schedule_e_line_for_category,
    settled_tax_relevant,
    tax_relevant_for_category,
    tax_relevant_vote,
)
from app.core.category_tax_field_constants import SCHEDULE_E_LINE_FIELD, TAX_RELEVANT_FIELD
from app.core.tags import CATEGORY_TO_SCHEDULE_E
from app.models.properties.property_classification import PropertyClassification
from app.models.transactions.transaction import Transaction
from app.repositories.properties import property_repo


async def property_classifications(
    db: AsyncSession, organization_id: uuid.UUID, property_ids: Iterable[uuid.UUID | None],
) -> dict[uuid.UUID, PropertyClassification]:
    """The classification of each of these properties, by id (missing ids are left out)."""
    ids = sorted({pid for pid in property_ids if pid is not None}, key=str)
    names = await property_repo.get_classifications_by_ids(db, organization_id, ids) if ids else {}
    return {pid: PropertyClassification[name] for pid, name in names.items()}


async def property_classification_of(
    db: AsyncSession, organization_id: uuid.UUID, property_id: uuid.UUID | None,
) -> PropertyClassification | None:
    """The classification of the one property a row is filed under; None for no property (or a split)."""
    if property_id is None:
        return None
    return (await property_classifications(db, organization_id, [property_id])).get(property_id)


def classification_of(
    classifications: Mapping[uuid.UUID, PropertyClassification], txn: Transaction,
) -> PropertyClassification | None:
    """The row's property's classification out of ones already loaded; None for no property (or a split)."""
    return classifications.get(txn.property_id) if txn.property_id else None


def refile_tax_fields(
    txn: Transaction,
    *,
    old_category: str,
    property_classification: PropertyClassification | None,
    rescoped: bool = False,
    chosen: Collection[str] = (),
) -> None:
    """Bring ``tax_relevant`` and ``schedule_e_line`` in line with the row's new category or scope.

    Call it after the row's category, scope and property are set, with the
    classification of that property. The line moves with the category unless
    someone chose a different one (``schedule_e_line_after_category_change``).
    A row whose scope changed (``rescoped``) takes the category's own line for
    its new scope: a personal row's line was forced off, which nobody chose,
    and only a rental row has a Schedule E line. ``chosen`` names the fields
    the same edit set explicitly (``TAX_RELEVANT_FIELD``,
    ``SCHEDULE_E_LINE_FIELD``): a person's value wins over the derived one.
    """
    if TAX_RELEVANT_FIELD not in chosen:
        txn.tax_relevant = tax_relevant_for_category(txn.category, txn.transaction_scope, property_classification)
    if SCHEDULE_E_LINE_FIELD not in chosen:
        txn.schedule_e_line = (
            schedule_e_line_for_category(txn.category, txn.transaction_scope) if rescoped
            else schedule_e_line_after_category_change(
                txn.schedule_e_line, old_category, txn.category, txn.transaction_scope,
            )
        )


def tax_vote(txn: Transaction, classifications: Mapping[uuid.UUID, PropertyClassification]) -> bool | None:
    """The row's ``tax_relevant_vote`` with its fields as they are now: take it before they change."""
    return tax_relevant_vote(
        txn.tax_relevant, txn.category, txn.transaction_scope, classification_of(classifications, txn),
    )


def settle_tax_relevant(
    txn: Transaction,
    votes: Iterable[bool | None],
    classifications: Mapping[uuid.UUID, PropertyClassification],
) -> None:
    """Set the row's ``tax_relevant`` from ``votes``, for its final category, scope and property."""
    txn.tax_relevant = settled_tax_relevant(
        votes, txn.category, txn.transaction_scope, classification_of(classifications, txn),
    )


def carry_schedule_e_line(target: Transaction, source: Transaction, *, old_category: str) -> None:
    """``target`` took ``source``'s category, so it takes the line ``source`` holds for it.

    Call it once ``target``'s scope is final. A line someone chose on
    ``target`` (one that isn't ``old_category``'s own) stays; a missing one is
    never a choice, since nobody can clear a line.
    """
    if not target.schedule_e_line or target.schedule_e_line == CATEGORY_TO_SCHEDULE_E.get(old_category):
        target.schedule_e_line = carried_schedule_e_line(
            source.schedule_e_line, target.category, target.transaction_scope,
        )
