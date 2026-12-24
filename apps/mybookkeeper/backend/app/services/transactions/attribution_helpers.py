"""DB-aware helpers shared by the attribution pipeline and the review API.

Extracted from ``attribution_service`` so that module stays under the
file-size growth guard. These two helpers resolve tenant→property links and
fetch the org's active ``lease_signed`` applicants; both the ingestion-time
auto-attribution pipeline and the host-facing review/manual-attribute paths
depend on them.
"""
import datetime as _dt
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.applicant_enums import TENANT_STAGE
from app.core.tenancy_window_constants import ROSTER_PAGE_SIZE
from app.models.applicants.applicant import Applicant
from app.models.transactions.transaction import Transaction
from app.repositories import attribution_repo
from app.repositories.applicants import applicant_repo
from app.repositories.leases import pending_rent_receipt_repo
from app.repositories.properties import property_repo
from app.services.transactions.placement_precedence import is_placed
from app.services.transactions.row_invariants import enforce_row_invariants
from app.services.leases.listing_resolution import (
    houses_holding_date,
    resolve_property_id_for_applicant,
)
from app.services.leases.receipt_refresh import refresh_open_receipt


async def get_tenant_roster(
    db: AsyncSession,
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
) -> list[Applicant]:
    """Fetch every non-deleted lease_signed applicant, ended ones included.

    Whether a tenant could have paid a given payment is decided per payment
    date by ``tenancy_window``, so ended tenants must be loaded. Pages through
    the whole roster and dedupes by id so a large roster is never truncated.
    """
    by_id: dict[uuid.UUID, Applicant] = {}
    offset = 0
    while True:
        page = await applicant_repo.list_tenants(
            db,
            organization_id=organization_id,
            user_id=user_id,
            include_ended=True,
            limit=ROSTER_PAGE_SIZE,
            offset=offset,
        )
        for applicant in page:
            by_id.setdefault(applicant.id, applicant)
        if len(page) < ROSTER_PAGE_SIZE:
            return list(by_id.values())
        offset += ROSTER_PAGE_SIZE


async def _get_property_id_for_applicant(
    db: AsyncSession,
    applicant: Applicant,
    organization_id: uuid.UUID,
    on: _dt.date,
) -> uuid.UUID | None:
    """Resolve the property an applicant's rent dated ``on`` is filed under.

    Prefers the house their lease records (``signed_leases.property_id``), so a
    tenant of a house with no listing is still tied to it; falls back to the
    lease's listing, then the inquiry's listing. Returns None when nothing
    names a house — the money then lands in the dashboard's "Unassigned"
    bucket.
    """
    return await resolve_property_id_for_applicant(db, applicant, organization_id, on)


def require_tenant(applicant: Applicant) -> None:
    """Only a lease_signed applicant receives rent, as in the auto-attribution roster."""
    if applicant.stage != TENANT_STAGE:
        raise ValueError("Applicant is not a tenant")


async def queue_if_houses_conflict(
    db: AsyncSession,
    txn: Transaction,
    applicant: Applicant,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
) -> bool:
    """Send the payment to the review queue when two houses claim its date.

    A tenant whose leases at different houses both hold the payment date (a
    move with overlapping terms) cannot be filed by guessing; the host picks.
    A payment the host already placed under a house is not guessed at. Otherwise
    a manual link or confirm files under the later-starting lease, unless the
    host passes the house to ``confirm_review`` (see ``place_picked_house``).
    """
    if is_placed(txn):
        return False
    if len(await houses_holding_date(db, applicant, organization_id, txn.transaction_date)) < 2:
        return False
    await attribution_repo.create(
        db,
        user_id=user_id,
        organization_id=organization_id,
        transaction_id=txn.id,
        proposed_applicant_id=applicant.id,
        confidence="fuzzy",
    )
    return True


async def place_picked_house(
    db: AsyncSession,
    txn: Transaction,
    applicant: Applicant,
    property_id: uuid.UUID,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
) -> None:
    """File the payment under the house the host picked.

    The pick must be a house a signed lease of the tenant holds the payment date at,
    grace windows included. The pick in this request wins over a house the payment is
    already filed under, and the payment's unsent receipt follows it; a payment whose
    receipt is sending or sent, or that is split across houses, is refused.
    """
    houses = await houses_holding_date(db, applicant, organization_id, txn.transaction_date, within_grace=True)
    if property_id not in houses:
        raise ValueError("That house does not hold a lease on the payment date")
    if txn.property_id == property_id:
        return
    if txn.property_splits:
        raise ValueError("This payment is split across houses; remove the split before choosing a house")
    receipt = await pending_rent_receipt_repo.get_by_transaction_id(db, txn.id, organization_id)
    if receipt is not None and receipt.status in ("sending", "sent"):
        house = await property_repo.get_by_id(db, txn.property_id, organization_id) if txn.property_id else None
        raise ValueError(
            f"This payment's receipt was already sent for {house.name if house else 'another house'}; "
            "its house can no longer change"
        )
    txn.property_id = property_id
    enforce_row_invariants(txn)
    await refresh_open_receipt(db, txn=txn, user_id=user_id, organization_id=organization_id)
