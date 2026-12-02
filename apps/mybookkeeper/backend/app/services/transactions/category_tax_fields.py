"""How a row's tax fields follow the category it is filed under.

``tax_relevant`` and ``schedule_e_line`` are derived from the category and the
scope (``core.category_tax_derivation``), not independent facts. A bank row
arrives ``uncategorized``: not tax-relevant, no line. Whoever files it under a
real category, a person in the editor or a payee rule, must bring both fields
along, or an approved expense silently drops out of the Schedule E totals,
which sum only tax-relevant rows that have a line. A writer that changes a
category or scope calls ``refile_tax_fields``.

A row that ends up with other rows' fields (a merge, "keep this one", a dedup
replace) settles ``tax_relevant`` from the rows' votes (``tax_vote``,
``settle_tax_relevant``), taken before anything changes: the vote of the row
whose value applies decides (a survivor's own, or the copy whose category a
merge took), and a dedup replace falls back to the other row's where that one
has none. It takes a carried line with ``carry_schedule_e_line``.

Transfers and personal rows are forced off afterwards by
``row_invariants.enforce_row_invariants``; the derivation agrees with that, so
the two never fight.
"""
from collections.abc import Collection, Iterable

from app.core.category_tax_derivation import (
    carried_schedule_e_line,
    schedule_e_line_after_category_change,
    schedule_e_line_for_category,
    settled_tax_relevant,
    tax_relevant_vote,
)
from app.core.category_tax_field_constants import SCHEDULE_E_LINE_FIELD, TAX_RELEVANT_FIELD
from app.core.tags import CATEGORY_TO_SCHEDULE_E
from app.models.transactions.transaction import Transaction


def refile_tax_fields(
    txn: Transaction,
    *,
    old_category: str,
    prior_vote: bool | None,
    rescoped: bool = False,
    chosen: Collection[str] = (),
) -> None:
    """Bring ``tax_relevant`` and ``schedule_e_line`` in line with the row's new category or scope.

    Call it after the row's category and scope are set. A new category
    derives ``tax_relevant`` afresh. Where the category stayed (only the
    scope moved, or the row was already on the category it is filed under),
    the row's own ``prior_vote`` (``tax_vote``, taken before the change) still
    decides: a False someone chose survives, and one that personal forced is
    no choice at all. Every caller passes it, so none can lose a choice by
    leaving it out.

    The line moves with the category unless someone chose a different one
    (``schedule_e_line_after_category_change``). A row whose scope changed
    (``rescoped``) takes the category's own line for its new scope: a personal
    row's line was forced off, which nobody chose, and only a rental row has a
    Schedule E line. ``chosen`` names the fields the same edit set explicitly
    (``TAX_RELEVANT_FIELD``, ``SCHEDULE_E_LINE_FIELD``): a person's value wins
    over the derived one.
    """
    if TAX_RELEVANT_FIELD not in chosen:
        own_vote = prior_vote if txn.category == old_category else None
        txn.tax_relevant = settled_tax_relevant(own_vote, (), txn.category, txn.transaction_scope)
    if SCHEDULE_E_LINE_FIELD not in chosen:
        txn.schedule_e_line = (
            schedule_e_line_for_category(txn.category, txn.transaction_scope) if rescoped
            else schedule_e_line_after_category_change(
                txn.schedule_e_line, old_category, txn.category, txn.transaction_scope,
            )
        )


def tax_vote(txn: Transaction) -> bool | None:
    """The row's ``tax_relevant_vote`` with its fields as they are now: take it before they change."""
    return tax_relevant_vote(txn.tax_relevant, txn.category, txn.transaction_scope)


def settle_tax_relevant(txn: Transaction, own_vote: bool | None, other_votes: Iterable[bool | None] = ()) -> None:
    """Set the row's ``tax_relevant`` by ``settled_tax_relevant``, for its final category and scope."""
    txn.tax_relevant = settled_tax_relevant(own_vote, other_votes, txn.category, txn.transaction_scope)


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
