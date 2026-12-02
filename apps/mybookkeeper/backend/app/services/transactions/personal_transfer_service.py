"""Personal transfers: payments that are neither income nor spending.

A Zelle from a sibling or a friend paying the person back is real money on
file, but counting it as rent would overstate income and tax. Marking it a
personal transfer keeps the row and takes it out of every total (totals count
only ``approved`` rows), resolves its Payment Review card, and remembers the
sender so their later payments are marked on arrival.

The last decision about a sender wins. Marking remembers them; confirming or
linking one of their payments to a tenant forgets them again
(``forget_sender_of``), since payments are checked against remembered senders
before tenant aliases.
"""
import uuid
from datetime import datetime, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.attribution_review_statuses import REVIEW_PERSONAL
from app.core.personal_sender_keys import sender_key
from app.core.tax_total_inputs import tax_total_inputs
from app.db.session import AsyncSessionLocal, unit_of_work
from app.models.transactions.transaction import Transaction
from app.repositories.leases import pending_rent_receipt_repo
from app.repositories.tax import tax_return_repo
from app.repositories.transactions import (
    attribution_repo,
    personal_transfer_sender_repo,
    transaction_repo,
)
from app.schemas.transactions.personal_transfer_mark_result import PersonalTransferMarkResult
from app.schemas.transactions.personal_transfer_sender_read import PersonalTransferSenderRead
from app.schemas.transactions.personal_transfer_unmark_result import PersonalTransferUnmarkResult
from app.services.transactions.personal_sender_matcher import find_matching_sender, key_matches, sender_matches
from app.services.transactions.personal_transfer_status import (
    can_mark,
    is_personal_transfer,
    mark_personal_transfer,
    unmark_personal_transfer,
)


async def mark_if_remembered_sender(
    db: AsyncSession, txn: Transaction, organization_id: uuid.UUID,
) -> bool:
    """Mark a newly arrived payment when its sender is remembered. Returns whether it was.

    The caller flags tax returns and owns the commit.
    """
    senders = await personal_transfer_sender_repo.list_by_payer_name(db, organization_id, txn.payer_name)
    if find_matching_sender(senders, payer_name=txn.payer_name, payer_handle=txn.payer_handle) is None:
        return False
    mark_personal_transfer(txn)
    return True


async def forget_sender_of(db: AsyncSession, txn: Transaction, organization_id: uuid.UUID) -> int:
    """Forget every remembered sender this payment matches. Returns how many."""
    senders = await personal_transfer_sender_repo.list_by_payer_name(db, organization_id, txn.payer_name)
    matching = [
        s.id for s in senders
        if sender_matches(s, payer_name=txn.payer_name, payer_handle=txn.payer_handle)
    ]
    return await personal_transfer_sender_repo.delete_ids(db, matching, organization_id)


async def mark(
    *, transaction_id: uuid.UUID, organization_id: uuid.UUID, user_id: uuid.UUID,
) -> PersonalTransferMarkResult:
    """Mark a transaction a personal transfer, remember its sender, and clear
    that sender's other open Payment Review cards. Idempotent.

    Any live row can be marked (paying a friend back is a personal transfer
    too); only a payment that names its sender teaches a rule.

    Locks are taken transaction rows first (one id-ordered batch), then the sender row,
    then the rest (cards, receipts, tax returns). Unmark, confirm and link also reach the
    sender row before the tax returns, and their transaction rows are locked before either,
    so concurrent writers queue instead of deadlocking. What was read before the locks is
    checked again once they are held, and every refusal is raised before the sender is
    remembered: another writer may have changed a row in between.

    Raises ``ValueError`` when the transaction is missing or deleted, can't be marked
    (a duplicate), or changed or was linked to a tenant while it was being marked.
    """
    async with unit_of_work() as db:
        seen = await transaction_repo.get_live_by_id(db, transaction_id, organization_id)
        if seen is None:
            raise ValueError("Transaction not found")
        key = sender_key(seen.payer_name, seen.payer_handle)
        was_unlinked = seen.applicant_id is None
        other_ids = await _other_open_cards_of(db, seen, key, organization_id)

        locked = {
            t.id: t
            for t in await transaction_repo.lock_live_transactions(db, [transaction_id, *other_ids], organization_id)
        }
        txn = locked.pop(transaction_id, None)
        if txn is None:
            raise ValueError("Transaction not found")
        if sender_key(txn.payer_name, txn.payer_handle) != key:
            raise ValueError("This payment changed while it was being marked. Please try again")
        if was_unlinked and txn.applicant_id is not None:
            raise ValueError("This payment was just linked to a tenant. Check it before marking it personal")
        if not is_personal_transfer(txn) and not can_mark(txn):
            raise ValueError("This transaction can't be marked as a personal transfer")

        remembered = None
        clearable: list[Transaction] = []
        if key is not None and txn.payer_name:
            sender = await personal_transfer_sender_repo.remember(
                db,
                organization_id=organization_id,
                created_by_user_id=user_id,
                payer_name=txn.payer_name,
                payer_handle=txn.payer_handle,
            )
            remembered = PersonalTransferSenderRead.model_validate(sender)
            open_cards = await attribution_repo.open_card_transaction_ids(db, organization_id, list(locked))
            clearable = [other for other in locked.values() if _still_clearable(other, key, open_cards)]

        # Only now the tax returns, after the sender row: unmark and confirm reach them in that order.
        await _mark_one(db, txn, organization_id)
        for other in clearable:
            await _mark_one(db, other, organization_id)
        return PersonalTransferMarkResult(
            transaction_id=txn.id, remembered_sender=remembered, also_cleared=len(clearable),
        )


async def unmark(
    *, transaction_id: uuid.UUID, organization_id: uuid.UUID, forget_sender: bool,
) -> PersonalTransferUnmarkResult:
    """Put a personal transfer back to the status it had, reopening its card.

    Raises ``ValueError`` when the transaction is missing, deleted or not marked.
    """
    async with unit_of_work() as db:
        txn = await _lock_live(db, transaction_id, organization_id)
        old_tax_inputs = tax_total_inputs(txn)
        unmark_personal_transfer(txn)
        back_in_review = await attribution_repo.reopen_personal_for_transaction(
            db, transaction_id=txn.id, organization_id=organization_id,
        )
        forgotten = await forget_sender_of(db, txn, organization_id) if forget_sender else 0
        await tax_return_repo.flag_unfiled_if_totals_moved(db, txn, old_tax_inputs)
        return PersonalTransferUnmarkResult(
            transaction_id=txn.id,
            status=txn.status,
            back_in_review=back_in_review,
            forgotten_senders=forgotten,
        )


async def list_senders(organization_id: uuid.UUID) -> list[PersonalTransferSenderRead]:
    async with AsyncSessionLocal() as db:
        rows = await personal_transfer_sender_repo.list_for_organization(db, organization_id)
        return [PersonalTransferSenderRead.model_validate(r) for r in rows]


async def forget_sender(*, sender_id: uuid.UUID, organization_id: uuid.UUID) -> bool:
    """Stop marking this sender's future payments. Payments already marked stay marked."""
    async with unit_of_work() as db:
        return await personal_transfer_sender_repo.delete_by_id(db, sender_id, organization_id)


async def _lock_live(db: AsyncSession, transaction_id: uuid.UUID, organization_id: uuid.UUID) -> Transaction:
    locked = await transaction_repo.lock_live_transactions(db, [transaction_id], organization_id)
    if not locked:
        raise ValueError("Transaction not found")
    return locked[0]


async def _other_open_cards_of(
    db: AsyncSession, txn: Transaction, key: tuple[str, str] | None, organization_id: uuid.UUID,
) -> list[uuid.UUID]:
    """The ids of the other payments the same sender has open Payment Review cards for, read without locking."""
    if key is None:
        return []
    cards = await attribution_repo.list_open_with_payer(db, organization_id)
    return [
        card.transaction.id for card in cards
        if card.transaction.id != txn.id and key_matches(
            sender_name=key[0], sender_handle=key[1],
            payer_name=card.transaction.payer_name, payer_handle=card.transaction.payer_handle,
        )
    ]


def _still_clearable(txn: Transaction, key: tuple[str, str], open_cards: set[uuid.UUID]) -> bool:
    """Whether a locked row is still what it looked like when picked: this sender's, in review, not a tenant's."""
    return (
        txn.id in open_cards
        and txn.applicant_id is None
        and can_mark(txn)
        and key_matches(
            sender_name=key[0], sender_handle=key[1], payer_name=txn.payer_name, payer_handle=txn.payer_handle,
        )
    )


async def _mark_one(db: AsyncSession, txn: Transaction, organization_id: uuid.UUID) -> None:
    """Mark one locked row: status, its open card, its unsent receipt, tax returns."""
    old_tax_inputs = tax_total_inputs(txn)
    mark_personal_transfer(txn)
    await attribution_repo.resolve_pending_for_transaction(
        db, transaction_id=txn.id, organization_id=organization_id, status=REVIEW_PERSONAL,
    )
    await pending_rent_receipt_repo.dismiss_pending_for_transactions(
        db,
        transaction_ids=[txn.id],
        organization_id=organization_id,
        dismissed_at=datetime.now(timezone.utc),
    )
    await tax_return_repo.flag_unfiled_if_totals_moved(db, txn, old_tax_inputs)
