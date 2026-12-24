"""Rent-payment attribution service.

Matches a ``payer_name`` extracted from an email to a ``lease_signed``
applicant and either:
  - auto-confirms (exact case-insensitive match), or
  - queues for host review (Levenshtein ≤ 2 fuzzy match), or
  - queues as unmatched (no candidate found).

Airbnb payouts are attributed via the cascade in ``airbnb_payout_matcher``
(res_code → property auto; single linked listing auto; listing-title-in-text
→ propose; else unmatched); non-auto outcomes go to the review queue, where
the operator resolves them via the property-confirm path.
"""
import logging
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.tax_total_inputs import tax_total_inputs
from app.db.session import AsyncSessionLocal, unit_of_work
from app.models.applicants.applicant import Applicant
from app.models.transactions.transaction import Transaction
from app.repositories import attribution_repo
from app.repositories import payer_alias_repo
from app.repositories.applicants import applicant_repo
from app.repositories.properties import property_repo
from app.repositories.tax import tax_return_repo
from app.repositories import transaction_repo as txn_repo
from app.services.leases import receipt_service
from app.services.transactions.airbnb_payout_attribution import attribute_airbnb_payout
from app.services.transactions.attribution_helpers import (
    get_tenant_roster,
    place_picked_house,
    _get_property_id_for_applicant,
    queue_if_houses_conflict,
    require_tenant,
)
from app.services.transactions import personal_transfer_service, tenancy_window
from app.services.transactions.attribution_matcher import find_best_match, find_tied_matches, resolve_alias
from app.services.transactions.personal_transfer_status import is_personal_transfer
from app.services.transactions.placement_precedence import is_placed
from app.services.transactions.row_invariants import enforce_row_invariants
from app.services.transactions.rent_payment_rules import file_as_rent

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
    is_airbnb_payout: bool = False,
    payer_handle: str | None = None,
    candidates: list[Applicant] | None = None,
) -> None:
    """Attempt to attribute a newly-created transaction to a tenant.

    Mutates ``txn`` in-place if an exact match is found. Writes to the review
    queue for fuzzy / unmatched / Airbnb-multi-listing cases. All writes are
    flushed into the caller's session; the caller owns the commit.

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
        user_id=user_id, is_airbnb_payout=is_airbnb_payout, payer_handle=payer_handle,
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

    # Pass 0 — learned alias. A payer the host previously confirmed / linked to
    # a tenant auto-attributes without review ("remember for next time"). This
    # runs BEFORE name matching and captures payers whose name differs from the
    # tenant's (a relative paying rent) — exactly what find_best_match can't do.
    roster = candidates if candidates is not None else await get_tenant_roster(
        db, organization_id=organization_id, user_id=user_id,
    )
    tenants = tenancy_window.tenants_on(roster, txn.transaction_date)
    tenant_ids = {t.id for t in tenants}
    # An alias to someone who was not a tenant on the payment's date is not a
    # candidate, so an ended sibling cannot keep an otherwise clear alias ambiguous.
    aliases = [
        a for a in await payer_alias_repo.list_by_payer_name(
            db, organization_id=organization_id, payer_name=payer_name
        )
        if a.applicant_id in tenant_ids
    ]
    alias_applicant_id, alias_outcome = resolve_alias(aliases, payer_handle)

    if alias_outcome == "ambiguous":
        # The payer name maps to more than one tenant and the handle (if any)
        # can't disambiguate. Refuse to guess — queue for manual review, the
        # same guard find_best_match applies to same-named tenants.
        logger.warning(
            "Ambiguous payer alias for txn %s: the payer maps to multiple "
            "tenants — queuing for manual review instead of auto-attributing.",
            txn.id,
        )
        await attribution_repo.create(
            db,
            user_id=user_id,
            organization_id=organization_id,
            transaction_id=txn.id,
            proposed_applicant_id=None,
            confidence="unmatched",
        )
        return

    if alias_outcome == "alias" and alias_applicant_id is not None:
        applicant = next(t for t in tenants if t.id == alias_applicant_id)
        if await queue_if_houses_conflict(db, txn, applicant, organization_id, user_id):
            return
        property_id = await _get_property_id_for_applicant(
            db, applicant, organization_id, txn.transaction_date,
        )
        txn.applicant_id = applicant.id
        txn.attribution_source = "auto_alias"
        file_as_rent(txn)
        # Auto-attributing a payment verifies it — promote out of the
        # unverified state so it counts in the dashboard, exactly as the
        # manual confirm/link paths do.
        txn.status = "approved"
        if property_id and not is_placed(txn):
            txn.property_id = property_id
            enforce_row_invariants(txn)
        logger.info(
            "Auto-attributed transaction %s to applicant %s via learned "
            "payer alias", txn.id, applicant.id,
        )
        await receipt_service.create_pending_receipt_in_session(
            db,
            transaction_id=txn.id,
            applicant_id=applicant.id,
            user_id=user_id,
            organization_id=organization_id,
        )
        return

    best, confidence = find_best_match(payer_name, tenants)
    if confidence == "ambiguous":
        # Same-named (or equally close) tenants whose windows overlap: if exactly
        # one of the TIED candidates holds a lease covering the payment date,
        # propose that tenant for review. Never auto-approved, and never a
        # different person than the tie.
        covering = tenancy_window.tenants_with_lease_covering(
            find_tied_matches(payer_name, tenants), txn.transaction_date,
        )
        if len(covering) == 1:
            best, confidence = covering[0], "fuzzy"

    if confidence == "ambiguous":
        # Two or more lease_signed tenants share this name — refuse to guess.
        # Falls through to the review queue (proposed_applicant_id=None,
        # queued "unmatched") so the host disambiguates via the picker rather
        # than the payment silently landing on the wrong same-named tenant.
        logger.warning(
            "Ambiguous attribution for txn %s: the payer name matches multiple "
            "lease_signed tenants — queuing for manual review instead of "
            "auto-attributing.",
            txn.id,
        )

    if confidence == "auto_exact" and best is not None:
        if await queue_if_houses_conflict(db, txn, best, organization_id, user_id):
            return
        property_id = await _get_property_id_for_applicant(
            db, best, organization_id, txn.transaction_date,
        )
        txn.applicant_id = best.id
        txn.attribution_source = "auto_exact"
        file_as_rent(txn)
        # Auto-attributing a payment verifies it (see auto_alias branch above).
        txn.status = "approved"
        if property_id and not is_placed(txn):
            txn.property_id = property_id
            enforce_row_invariants(txn)
        logger.info(
            "Auto-attributed transaction %s to applicant %s (exact match)",
            txn.id, best.id,
        )
        await receipt_service.create_pending_receipt_in_session(
            db,
            transaction_id=txn.id,
            applicant_id=best.id,
            user_id=user_id,
            organization_id=organization_id,
        )
        return

    # Queue for review — fuzzy or unmatched
    proposed_applicant_id = best.id if best is not None else None
    queue_confidence = confidence if confidence in ("fuzzy",) else "unmatched"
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


# ---------------------------------------------------------------------------
# API-level service functions
# ---------------------------------------------------------------------------

async def list_review_queue(
    *,
    organization_id: uuid.UUID,
    limit: int = 100,
    offset: int = 0,
) -> list:
    async with AsyncSessionLocal() as db:
        return list(await attribution_repo.list_pending(
            db, organization_id, limit=limit, offset=offset,
        ))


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
    host: pass ``property_id`` with ``applicant_id`` to pick the house, or place
    the transaction first (a placed payment keeps its house).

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
            # Fetch the applicant to verify it belongs to this org
            applicant = await applicant_repo.get(
                db,
                applicant_id=chosen_applicant_id,
                organization_id=organization_id,
                user_id=user_id,
            )
            if not applicant:
                raise ValueError("Applicant not found")
            require_tenant(applicant)
            if applicant_id and property_id:
                await place_picked_house(db, txn, applicant, property_id, organization_id)

            txn.applicant_id = applicant.id
            txn.attribution_source = "auto_fuzzy_confirmed"
            file_as_rent(txn)
            # Confirming an attribution verifies the payment — promote it out of
            # the pending / unverified review state so it counts in the dashboard.
            txn.status = "approved"

            # Resolve property from applicant's active lease if not already set
            if not is_placed(txn):
                resolved_property_id = await _get_property_id_for_applicant(
                    db, applicant, organization_id, txn.transaction_date,
                )
                if resolved_property_id:
                    txn.property_id = resolved_property_id
                    enforce_row_invariants(txn)

            await attribution_repo.resolve(db, row, "confirmed")
            await receipt_service.create_pending_receipt_in_session(
                db,
                transaction_id=txn.id,
                applicant_id=applicant.id,
                user_id=user_id,
                organization_id=organization_id,
            )
            # Remember this payer -> tenant so future payments from the same
            # payer auto-attribute (Pass 0 in maybe_attribute_payment). The
            # handle (when the original notification carried one) disambiguates
            # this tenant from a different person who shares the payer's name.
            if txn.payer_name:
                await payer_alias_repo.upsert(
                    db,
                    user_id=user_id,
                    organization_id=organization_id,
                    payer_name=txn.payer_name,
                    applicant_id=applicant.id,
                    source="confirm",
                    payer_handle=txn.payer_handle,
                )
                await personal_transfer_service.forget_sender_of(db, txn, organization_id)
            await tax_return_repo.flag_unfiled_if_totals_moved(db, txn, old_tax_inputs)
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

