"""How a row's tax fields follow the category it is filed under.

``tax_relevant`` and ``schedule_e_line`` are derived from the category, the
scope and the property (``core.category_tax_derivation``), not independent
facts. A bank row arrives ``uncategorized``: not tax-relevant, no line. Whoever
files it under a real category, a person in the editor or a payee rule, must
bring both fields along, or an approved expense silently drops out of the
Schedule E totals, which sum only tax-relevant rows that have a line. A writer
that changes a category calls ``refile_tax_fields``, or ``carry_tax_fields``
when the category comes from another row that has its own values.

Transfers and personal rows are forced off afterwards by
``row_invariants.enforce_row_invariants``; the derivation agrees with that, so
the two never fight.
"""
import uuid
from collections.abc import Collection, Iterable

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.category_tax_derivation import (
    carried_schedule_e_line,
    carried_tax_relevant,
    schedule_e_line_after_category_change,
    schedule_e_line_for_category,
    tax_relevant_for_category,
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


def refile_tax_fields(
    txn: Transaction,
    *,
    old_category: str,
    property_classification: PropertyClassification | None,
    was_personal: bool = False,
    chosen: Collection[str] = (),
) -> None:
    """Bring ``tax_relevant`` and ``schedule_e_line`` in line with the row's new category.

    Call it after the row's category, scope and property are set, with the
    classification of that property. The line moves with the category unless
    someone chose a different one (``schedule_e_line_after_category_change``);
    a row that was personal has a line that was forced off, which nobody chose,
    so it takes the category's own. Only a rental row gets a Schedule E line.
    ``chosen`` names the fields the same edit set explicitly
    (``TAX_RELEVANT_FIELD``, ``SCHEDULE_E_LINE_FIELD``): a person's value wins
    over the derived one.
    """
    if TAX_RELEVANT_FIELD not in chosen:
        txn.tax_relevant = tax_relevant_for_category(txn.category, txn.transaction_scope, property_classification)
    if SCHEDULE_E_LINE_FIELD not in chosen:
        txn.schedule_e_line = (
            schedule_e_line_for_category(txn.category, txn.transaction_scope) if was_personal
            else schedule_e_line_after_category_change(
                txn.schedule_e_line, old_category, txn.category, txn.transaction_scope,
            )
        )


def carry_tax_fields(
    target: Transaction,
    source: Transaction,
    *,
    old_category: str,
    property_classification: PropertyClassification | None,
) -> None:
    """``target`` took ``source``'s category, so it takes the tax fields ``source`` holds for it.

    Call it once ``target``'s scope and property are final, with that
    property's classification. ``source``'s values were decided for that
    category (by a reading, a person or a rule), so they travel with it, within
    what ``target``'s scope and property allow (``carried_tax_relevant``,
    ``carried_schedule_e_line``). A line someone chose on ``target`` (one that
    isn't ``old_category``'s own) stays.
    """
    target.tax_relevant = carried_tax_relevant(
        source_tax_relevant=source.tax_relevant, source_scope=source.transaction_scope,
        category=target.category, target_scope=target.transaction_scope,
        target_classification=property_classification,
    )
    if target.schedule_e_line == CATEGORY_TO_SCHEDULE_E.get(old_category):
        target.schedule_e_line = carried_schedule_e_line(
            source.schedule_e_line, target.category, target.transaction_scope,
        )
