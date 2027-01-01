"""Confirming a review-queue row against a tenant: the applicant branch of ``confirm_review``."""
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.transactions.rent_attribution_review_queue import (
    RentAttributionReviewQueue,
)
from app.models.transactions.transaction import Transaction
from app.repositories import attribution_repo, payer_alias_repo
from app.repositories.applicants import applicant_repo
from app.repositories.tax import tax_return_repo
from app.services.leases import receipt_service
from app.services.transactions import personal_transfer_service
from app.services.transactions.attribution_helpers import (
    _get_property_id_for_applicant,
    place_picked_house,
    require_tenant,
)
from app.services.transactions.placement_precedence import is_placed
from app.services.transactions.rent_payment_rules import file_as_rent
from app.services.transactions.row_invariants import enforce_row_invariants


async def confirm_applicant_review(
    db: AsyncSession,
    *,
    row: RentAttributionReviewQueue,
    txn: Transaction,
    applicant_id: uuid.UUID,
    picked_house_id: uuid.UUID | None,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    old_tax_inputs: tuple[object, ...] | None,
) -> None:
    """Attribute the payment to the tenant, file it, remember the payer and resolve the row.

    ``picked_house_id`` is the house the host chose for a tenant with leases at two
    houses; without one the payment is filed under the lease choice for its date.
    """
    # Fetch the applicant to verify it belongs to this org
    applicant = await applicant_repo.get(
        db, applicant_id=applicant_id, organization_id=organization_id, user_id=user_id,
    )
    if not applicant:
        raise ValueError("Applicant not found")
    require_tenant(applicant)
    if picked_house_id is not None:
        await place_picked_house(db, txn, applicant, picked_house_id, organization_id, user_id)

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
    # Remember this payer -> tenant so future payments from the same payer
    # auto-attribute (Pass 0 in maybe_attribute_payment), except once the tenant's lease
    # ran out and the host never ended the tenancy: those are proposed again until the
    # host records a renewal or ends the tenancy. The handle (when the
    # original notification carried one) disambiguates this tenant from a
    # different person who shares the payer's name.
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
