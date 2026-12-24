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

from app.core.tenancy_window_constants import ROSTER_PAGE_SIZE
from app.models.applicants.applicant import Applicant
from app.repositories.applicants import applicant_repo
from app.services.leases.listing_resolution import resolve_property_id_for_applicant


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
