"""Attributes an Airbnb payout to a property via the ``airbnb_payout_matcher`` cascade.

Extracted from ``attribution_service`` (which calls it from
``maybe_attribute_payment``) so that module stays under the file-size growth guard.
Writes flush into the caller's session; the caller owns the commit.
"""
import logging
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.attribution_review_statuses import REVIEW_CONFIRMED
from app.core.transaction_statuses import COUNTED_STATUS
from app.models.transactions.rent_attribution_review_queue import RentAttributionReviewQueue
from app.models.transactions.transaction import Transaction
from app.repositories import attribution_repo
from app.repositories import booking_statement_repo
from app.repositories.listings import listing_repo
from app.services.transactions.airbnb_payout_matcher import (
    decide_airbnb_attribution,
    parse_res_code,
)
from app.services.transactions.placement_precedence import is_placed
from app.services.transactions.row_invariants import enforce_row_invariants
from app.services.transactions.rent_payment_rules import file_as_rent

logger = logging.getLogger(__name__)


async def attribute_airbnb_payout(
    db: AsyncSession,
    *,
    txn: Transaction,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    open_card: RentAttributionReviewQueue | None = None,
) -> None:
    """Attribute an Airbnb payout to a property via the matcher cascade.

    res_code→property and single-linked-listing auto-attribute; a listing
    title found in the payout text is proposed for review; anything else is
    queued unmatched. See ``airbnb_payout_matcher``. A payout already queued is
    passed with its ``open_card``, which is closed when the payout is filed and
    otherwise left as it is.
    """
    airbnb_listings = await listing_repo.list_by_channel(
        db,
        organization_id=organization_id,
        user_id=user_id,
        channel="airbnb",
    )

    res_code = parse_res_code(txn.description)
    stmt = (
        await booking_statement_repo.find_by_res_code(db, organization_id, res_code)
        if res_code
        else None
    )
    match = decide_airbnb_attribution(
        res_code_property_id=stmt.property_id if stmt else None,
        airbnb_listings=airbnb_listings,
        txn_description=txn.description,
        txn_address=txn.address,
    )

    # A payout read from an email is held, with the property only proposed, until
    # the bank reports the money (``confirm_income_by_bank``).
    if match.confidence == "auto" and txn.status == COUNTED_STATUS:
        # decide_airbnb_attribution only returns "auto" with a non-None
        # property_id (both auto branches gate on `... is not None`).
        # Preserve the idempotency guard — never overwrite a set property_id.
        # Rent, even off a personal account: rental scope, on the rents line.
        file_as_rent(txn)
        if not is_placed(txn):
            txn.property_id = match.property_id
            enforce_row_invariants(txn)
        txn.attribution_source = "auto_exact"
        logger.info(
            "Auto-attributed Airbnb payout %s to property %s (res_code=%s)",
            txn.id, match.property_id, res_code,
        )
        if open_card is not None:
            await attribution_repo.resolve(db, open_card, REVIEW_CONFIRMED)
        return

    if open_card is not None:
        return

    if match.confidence in ("auto", "propose"):
        await attribution_repo.create(
            db,
            user_id=user_id,
            organization_id=organization_id,
            transaction_id=txn.id,
            proposed_applicant_id=None,
            proposed_property_id=match.property_id,
            confidence="fuzzy",
        )
        logger.info(
            "Queued Airbnb payout %s for review with proposed property %s",
            txn.id, match.property_id,
        )
        return

    # Unmatched — queue for review with no proposal
    await attribution_repo.create(
        db,
        user_id=user_id,
        organization_id=organization_id,
        transaction_id=txn.id,
        proposed_applicant_id=None,
        confidence="unmatched",
    )
    logger.info(
        "Queued Airbnb payout %s for review (unmatched; %d airbnb listings)",
        txn.id, len(airbnb_listings),
    )
