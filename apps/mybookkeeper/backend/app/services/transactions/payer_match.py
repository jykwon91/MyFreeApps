"""Which tenant a payer name points at. Reads only; ``attribution_service`` decides what to do."""
import logging
import uuid
from dataclasses import dataclass
from typing import Literal

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.applicants.applicant import Applicant
from app.models.transactions.transaction import Transaction
from app.repositories import payer_alias_repo
from app.services.transactions import tenancy_window
from app.services.transactions.attribution_matcher import (
    find_best_match,
    find_tied_matches,
    resolve_alias,
)

logger = logging.getLogger(__name__)

_CERTAIN = ("auto_alias", "auto_exact")


@dataclass(frozen=True)
class PayerMatch:
    applicant: Applicant | None
    confidence: Literal["auto_alias", "auto_exact", "fuzzy", "ambiguous", "unmatched"]

    @property
    def is_certain(self) -> bool:
        return self.applicant is not None and self.confidence in _CERTAIN


async def match_payer(
    db: AsyncSession,
    *,
    txn: Transaction,
    payer_name: str,
    payer_handle: str | None,
    roster: list[Applicant],
    organization_id: uuid.UUID,
) -> PayerMatch:
    """A learned alias first, then the tenant's name, among tenants on the payment's date."""
    # A payer the host previously confirmed or linked to a tenant ("remember for next
    # time"), which also covers a name unlike the tenant's (a relative paying rent).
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
        # can't disambiguate. Refuse to guess.
        logger.warning(
            "Ambiguous payer alias for txn %s: the payer maps to multiple "
            "tenants, queuing for manual review.",
            txn.id,
        )
        return PayerMatch(None, "ambiguous")

    alias_tenant = next((t for t in tenants if t.id == alias_applicant_id), None)
    if alias_outcome == "alias" and alias_tenant is not None:
        # A tenant whose lease ran out long ago and was never ended is proposed, never certain.
        lapsed = tenancy_window.is_lapsed_on(alias_tenant, txn.transaction_date)
        return PayerMatch(alias_tenant, "fuzzy" if lapsed else "auto_alias")

    best, confidence = find_best_match(payer_name, tenants)
    if confidence == "ambiguous":
        # Same-named (or equally close) tenants whose windows overlap: if exactly
        # one of the TIED candidates holds a lease covering the payment date,
        # propose that tenant for review. Never certain, and never a different
        # person than the tie.
        covering = tenancy_window.tenants_with_lease_covering(
            find_tied_matches(payer_name, tenants), txn.transaction_date,
        )
        if len(covering) == 1:
            return PayerMatch(covering[0], "fuzzy")
        # Refuse to guess: the host disambiguates with the picker rather than the
        # payment silently landing on the wrong same-named tenant.
        logger.warning(
            "Ambiguous attribution for txn %s: the payer name matches multiple "
            "lease_signed tenants, queuing for manual review.",
            txn.id,
        )
        return PayerMatch(None, "ambiguous")

    if confidence == "auto_exact" and best is not None and tenancy_window.is_lapsed_on(best, txn.transaction_date):
        confidence = "fuzzy"
    return PayerMatch(best, confidence or "unmatched")
