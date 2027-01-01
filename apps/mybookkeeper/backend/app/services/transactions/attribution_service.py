"""Rent-payment attribution service.

Matches a payment's ``payer_name`` to a ``lease_signed`` applicant and either:
  - files it (the bank named the payer, and it is a learned alias or an exact
    name), or
  - queues it for host review with that tenant proposed (a fuzzy match, or any
    payer name read from an email, which is never approved on its own), or
  - queues as unmatched (no candidate found).

Airbnb payouts are attributed via the cascade in ``airbnb_payout_matcher``
(res_code → property auto; single linked listing auto; listing-title-in-text
→ propose; else unmatched); non-auto outcomes go to the review queue, where
the operator resolves them via the property-confirm path.
"""
import logging
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.attribution_review_statuses import REVIEW_CONFIRMED, REVIEW_PENDING
from app.core.tax_total_inputs import tax_total_inputs
from app.core.transaction_statuses import COUNTED_STATUS, REVIEWABLE_STATUSES, UNVERIFIED_STATUS
from app.db.session import AsyncSessionLocal, unit_of_work
from app.models.applicants.applicant import Applicant
from app.models.transactions.rent_attribution_review_queue import RentAttributionReviewQueue
from app.models.transactions.transaction import Transaction
from app.repositories import attribution_repo, payer_alias_repo
from app.repositories import transaction_repo as txn_repo
from app.repositories.applicants import applicant_repo
from app.repositories.properties import property_repo
from app.repositories.tax import tax_return_repo
from app.schemas.transactions.attribution import AttributionReviewItemRead
from app.services.leases import receipt_service
from app.services.leases.listing_resolution import houses_holding_date
from app.services.transactions import personal_transfer_service
from app.services.transactions.airbnb_payout_attribution import attribute_airbnb_payout
from app.services.transactions.attribution_confirm import confirm_applicant_review
from app.services.transactions.attribution_helpers import (
    _get_property_id_for_applicant,
    get_tenant_roster,
    queue_if_houses_conflict,
    require_tenant,
)
from app.services.transactions.attribution_review_items import to_review_items
from app.services.transactions.awaiting_payer_proof import is_awaiting_payer_proof
from app.services.transactions.payer_match import PayerMatch, match_payer
from app.services.transactions.personal_transfer_status import is_personal_transfer
from app.services.transactions.placement_precedence import is_placed
from app.services.transactions.rent_payment_rules import file_as_rent
from app.services.transactions.row_invariants import enforce_row_invariants

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Main attribution entry-point (called from extraction_persistence)
# ---------------------------------------------------------------------------

async def maybe_attribute_payment(
    db: AsyncSession,
    *,
    txn: Transaction,
    payer_name: str | None,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    payer_confirmed_by_bank: bool,
    is_airbnb_payout: bool = False,
    payer_handle: str | None = None,
    candidates: list[Applicant] | None = None,
) -> None:
    """Attempt to attribute a newly-created transaction to a tenant.

    Mutates ``txn`` in-place on an exact or alias match of a payer the bank named
    (``payer_confirmed_by_bank``). A payer read from an email is only proposed,
    and its row never stays approved. Writes to the review queue for that and for
    fuzzy / unmatched / Airbnb cases. All writes are flushed into the caller's
    session; the caller owns the commit.

    This function is idempotent — it silently skips if the transaction already
    has an ``applicant_id`` set. An attribution that changes what the row adds to
    a tax return's totals marks the unfiled returns out of date.

    ``candidates`` is the org's lease_signed roster (ended tenants included),
    which a batch caller loads once; it is loaded here when omitted. Who may
    receive the payment is decided by the transaction date
    (``tenancy_window``), never by today's date.
    """
    old_tax_inputs = tax_total_inputs(txn)
    await _attribute_payment(
        db, txn=txn, payer_name=payer_name, organization_id=organization_id,
        user_id=user_id, payer_confirmed_by_bank=payer_confirmed_by_bank,
        is_airbnb_payout=is_airbnb_payout, payer_handle=payer_handle,
        candidates=candidates,
    )
    await tax_return_repo.flag_unfiled_if_totals_moved(db, txn, old_tax_inputs)


async def _attribute_payment(
    db: AsyncSession,
    *,
    txn: Transaction,
    payer_name: str | None,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    payer_confirmed_by_bank: bool,
    is_airbnb_payout: bool,
    payer_handle: str | None,
    candidates: list[Applicant] | None,
) -> None:
    if txn.applicant_id is not None:
        return  # already attributed

    # Attribution links a rent *payment* (or payout) to a tenant/property and
    # stamps category="rental_revenue". It must never run on an expense — e.g.
    # a management-commission line on a property-management statement — or the
    # row ends up transaction_type="expense" + category="rental_revenue" and
    # violates the chk_txn_type_category constraint at insert time, failing the
    # whole sync item.
    if txn.transaction_type != "income":
        return

    # --- Airbnb payout path ---------------------------------------------------
    if is_airbnb_payout:
        await attribute_airbnb_payout(db, txn=txn, organization_id=organization_id, user_id=user_id)
        return

    if not payer_name:
        return  # nothing to match

    # Store payer_name + handle on the transaction for future re-attribution
    # (confirm / manual-link read them back to seed the learned alias).
    txn.payer_name = payer_name
    txn.payer_handle = payer_handle

    # A personal transfer (marked on a copy this row replaces, or from a
    # remembered sender) is not rent, so there is nothing to attribute or review.
    if is_personal_transfer(txn) or await personal_transfer_service.mark_if_remembered_sender(
        db, txn, organization_id,
    ):
        return

    roster = candidates if candidates is not None else await get_tenant_roster(
        db, organization_id=organization_id, user_id=user_id,
    )
    match = await match_payer(
        db, txn=txn, payer_name=payer_name, payer_handle=payer_handle,
        roster=roster, organization_id=organization_id,
    )

    if match.is_certain and payer_confirmed_by_bank:
        if await queue_if_houses_conflict(db, txn, match.applicant, organization_id, user_id):
            return
        await _file_as_tenant_rent(db, txn, match, organization_id=organization_id, user_id=user_id)
        return

    # An email's payer name is whatever its sender wrote: the tenant it points at is
    # only proposed, and the payment counts nowhere until the host or the bank says so.
    if not payer_confirmed_by_bank and txn.status == COUNTED_STATUS:
        txn.status = UNVERIFIED_STATUS

    proposed_applicant_id = match.applicant.id if match.applicant is not None else None
    queue_confidence = "fuzzy" if match.applicant is not None else "unmatched"
    await attribution_repo.create(
        db,
        user_id=user_id,
        organization_id=organization_id,
        transaction_id=txn.id,
        proposed_applicant_id=proposed_applicant_id,
        confidence=queue_confidence,
    )
    logger.info(
        "Queued transaction %s for attribution review (confidence=%s, proposed=%s)",
        txn.id, queue_confidence, proposed_applicant_id,
    )


async def _file_as_tenant_rent(
    db: AsyncSession,
    txn: Transaction,
    match: PayerMatch,
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
) -> None:
    applicant = match.applicant
    property_id = await _get_property_id_for_applicant(
        db, applicant, organization_id, txn.transaction_date,
    )
    txn.applicant_id = applicant.id
    txn.attribution_source = match.confidence
    file_as_rent(txn)
    # Auto-attributing a payment verifies it — promote out of the
    # unverified state so it counts in the dashboard, exactly as the
    # manual confirm/link paths do.
    txn.status = COUNTED_STATUS
    if property_id and not is_placed(txn):
        txn.property_id = property_id
        enforce_row_invariants(txn)
    logger.info(
        "Auto-attributed transaction %s to applicant %s (%s)",
        txn.id, applicant.id, match.confidence,
    )
    await receipt_service.create_pending_receipt_in_session(
        db,
        transaction_id=txn.id,
        applicant_id=applicant.id,
        user_id=user_id,
        organization_id=organization_id,
    )


async def confirm_income_by_bank(
    db: AsyncSession,
    *,
    txn: Transaction,
    organization_id: uuid.UUID,
    bank_payer: str | None,
    bank_row_counted: bool,
) -> None:
    """Count income an email brought in, now that the bank reports the same money.

    Whose it is still takes proof: it is filed only under a tenant the bank itself
    names and who is a certain match, or under a payout's certain property. Anything
    less stays on its Payment Review card, as the bank's own row would.
    ``bank_row_counted`` says a counted bank row was folded into ``txn``, whose
    money then stays counted whatever the email left to review.
    """
    if txn.transaction_type != "income" or txn.status not in REVIEWABLE_STATUSES:
        return
    card = await attribution_repo.get_by_transaction_id(db, txn.id, organization_id)
    card_answered = card is not None and card.status != REVIEW_PENDING
    if not bank_row_counted and (card_answered or not is_awaiting_payer_proof(txn)):
        return
    old_tax_inputs = tax_total_inputs(txn)
    txn.status = COUNTED_STATUS
    if txn.applicant_id is None and not card_answered:
        await _file_by_bank_payer(db, txn, card, bank_payer=bank_payer, organization_id=organization_id)
    await tax_return_repo.flag_unfiled_if_totals_moved(db, txn, old_tax_inputs)


async def _file_by_bank_payer(
    db: AsyncSession,
    txn: Transaction,
    card: RentAttributionReviewQueue | None,
    *,
    bank_payer: str | None,
    organization_id: uuid.UUID,
) -> None:
    if card is None:
        if bank_payer and not txn.payer_name:
            await _attribute_payment(
                db, txn=txn, payer_name=bank_payer, organization_id=organization_id, user_id=txn.user_id,
                payer_confirmed_by_bank=True, is_airbnb_payout=False, payer_handle=None, candidates=None,
            )
        return
    if not txn.payer_name:
        # Only a payout is queued without a payer.
        await attribute_airbnb_payout(
            db, txn=txn, organization_id=organization_id, user_id=txn.user_id, open_card=card,
        )
        return
    normalize = payer_alias_repo.normalize_payer_name
    if bank_payer is None or normalize(bank_payer) != normalize(txn.payer_name):
        return
    roster = await get_tenant_roster(db, organization_id=organization_id, user_id=txn.user_id)
    # No handle: the row's came from the email, and must not pick between tenants.
    match = await match_payer(
        db, txn=txn, payer_name=txn.payer_name, payer_handle=None,
        roster=roster, organization_id=organization_id,
    )
    if not match.is_certain:
        return
    # A tenant with leases at two houses on the date stays on the card.
    if not is_placed(txn) and len(await houses_holding_date(
        db, match.applicant, organization_id, txn.transaction_date,
    )) >= 2:
        return
    await _file_as_tenant_rent(db, txn, match, organization_id=organization_id, user_id=txn.user_id)
    await attribution_repo.resolve(db, card, REVIEW_CONFIRMED)


# ---------------------------------------------------------------------------
# API-level service functions
# ---------------------------------------------------------------------------

async def list_review_queue(
    *,
    organization_id: uuid.UUID,
    limit: int = 100,
    offset: int = 0,
) -> list[AttributionReviewItemRead]:
    async with AsyncSessionLocal() as db:
        rows = await attribution_repo.list_pending(db, organization_id, limit=limit, offset=offset)
        return await to_review_items(db, rows, organization_id)


async def count_pending_reviews(organization_id: uuid.UUID) -> int:
    async with AsyncSessionLocal() as db:
        return await attribution_repo.count_pending(db, organization_id)


async def confirm_review(
    *,
    review_id: uuid.UUID,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    applicant_id: uuid.UUID | None = None,
    property_id: uuid.UUID | None = None,
) -> dict:
    """Confirm a review queue item against an applicant OR a property.

    Two attribution targets are supported:
      - **applicant** (tenant rent) — sets ``txn.applicant_id`` and creates a
        pending receipt. ``applicant_id`` overrides ``proposed_applicant_id``
        ("pick a different tenant").
      - **property** (Airbnb payout — no tenant) — sets ``txn.property_id``
        only; no receipt (an Airbnb payout has no tenant to receipt).
        ``property_id`` overrides ``proposed_property_id``.

    A tenant with leases at two houses on the payment date is queued for the
    host, who picks the house: ``applicant_id`` with ``property_id`` files the
    payment under that house (it must hold a lease on the date, grace included;
    the pick wins over a house already set, but not once the receipt is sent).

    What the person picked outranks a guess: an explicit ``applicant_id``, then
    an explicit ``property_id``, then ``proposed_applicant_id``, then
    ``proposed_property_id``.

    Mutates the linked transaction and sets category=rental_revenue.
    """
    async with unit_of_work() as db:
        row = await attribution_repo.get_by_id(db, review_id, organization_id)
        if not row:
            raise ValueError("Review item not found")
        if row.status != "pending":
            raise ValueError("Review item is already resolved")

        txn = await txn_repo.get_by_id(db, row.transaction_id, organization_id)
        if not txn:
            raise ValueError("Transaction not found")
        old_tax_inputs = tax_total_inputs(txn)

        chosen_applicant_id = applicant_id or (None if property_id else row.proposed_applicant_id)
        if chosen_applicant_id:
            await confirm_applicant_review(
                db, row=row, txn=txn, applicant_id=chosen_applicant_id,
                picked_house_id=property_id if applicant_id else None,
                organization_id=organization_id, user_id=user_id, old_tax_inputs=old_tax_inputs,
            )
            return {"ok": True, "transaction_id": str(txn.id)}

        # Property path — Airbnb payout, no tenant. Fail closed: a bad or
        # cross-org property_id raises and leaves the row pending + txn untouched.
        chosen_property_id = property_id or row.proposed_property_id
        if chosen_property_id:
            prop = await property_repo.get_by_id(db, chosen_property_id, organization_id)
            if not prop:
                raise ValueError("Property not found")

            # Rent, even off a personal account: rental scope, on the rents line.
            file_as_rent(txn)
            txn.property_id = prop.id
            enforce_row_invariants(txn)
            # An Airbnb payout has no tenant — re-attributing to a property
            # must not leave a stale applicant link on the transaction.
            txn.applicant_id = None
            txn.attribution_source = "manual"
            # Confirming the payout against a property verifies it.
            txn.status = "approved"
            await attribution_repo.resolve(db, row, "confirmed")
            await tax_return_repo.flag_unfiled_if_totals_moved(db, txn, old_tax_inputs)
            return {"ok": True, "transaction_id": str(txn.id)}

        raise ValueError("No applicant or property specified and no proposed candidate")


async def reject_review(
    *,
    review_id: uuid.UUID,
    organization_id: uuid.UUID,
) -> dict:
    """Reject a review queue item — transaction stays generic."""
    async with unit_of_work() as db:
        row = await attribution_repo.get_by_id(db, review_id, organization_id)
        if not row:
            raise ValueError("Review item not found")
        if row.status != "pending":
            raise ValueError("Review item is already resolved")
        await attribution_repo.resolve(db, row, "rejected")
        return {"ok": True}


async def attribute_manually(
    *,
    transaction_id: uuid.UUID,
    applicant_id: uuid.UUID,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
) -> dict:
    """Manually attribute a transaction to an applicant.

    If a pending review-queue row exists for this transaction (because the
    auto-pipeline previously couldn't decide), it is resolved as ``confirmed``
    in the same transaction so the host doesn't have to reject it separately.
    """
    async with unit_of_work() as db:
        txn = await txn_repo.get_by_id(db, transaction_id, organization_id)
        if not txn:
            raise ValueError("Transaction not found")
        if is_personal_transfer(txn):
            raise ValueError("This is marked as a personal transfer. Use \"Not a personal transfer\" first")
        old_tax_inputs = tax_total_inputs(txn)

        applicant = await applicant_repo.get(
            db,
            applicant_id=applicant_id,
            organization_id=organization_id,
            user_id=user_id,
        )
        if not applicant:
            raise ValueError("Applicant not found")
        require_tenant(applicant)

        txn.applicant_id = applicant.id
        txn.attribution_source = "manual"
        file_as_rent(txn)
        # Manually linking a tenant verifies the payment — promote it to
        # approved so it counts in the dashboard.
        txn.status = "approved"

        if not is_placed(txn):
            property_id = await _get_property_id_for_applicant(
                db, applicant, organization_id, txn.transaction_date,
            )
            if property_id:
                txn.property_id = property_id
                enforce_row_invariants(txn)

        review_row = await attribution_repo.get_by_transaction_id(
            db, transaction_id, organization_id
        )
        if review_row and review_row.status == "pending":
            await attribution_repo.resolve(db, review_row, status="confirmed")

        await receipt_service.create_pending_receipt_in_session(
            db,
            transaction_id=txn.id,
            applicant_id=applicant.id,
            user_id=user_id,
            organization_id=organization_id,
        )
        # Remember this payer -> tenant ("Link" is an explicit host association)
        # so future payments from the same payer auto-attribute. The handle
        # (when captured) disambiguates this tenant from a same-named payer.
        if txn.payer_name:
            await payer_alias_repo.upsert(
                db,
                user_id=user_id,
                organization_id=organization_id,
                payer_name=txn.payer_name,
                applicant_id=applicant.id,
                source="manual_link",
                payer_handle=txn.payer_handle,
            )
            await personal_transfer_service.forget_sender_of(db, txn, organization_id)
        await tax_return_repo.flag_unfiled_if_totals_moved(db, txn, old_tax_inputs)
        return {"ok": True, "transaction_id": str(txn.id)}

