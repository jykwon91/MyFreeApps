"""File synced income from tenants as rent.

A bank row carries no payer field, only the bank's description, so the payer
name is read out of it (``bank_payer_name_parser``) and handed to attribution:
a learned alias or an exact tenant name files it as that tenant's rent on their
property; a near match or an unknown sender goes to the rent review queue. Income
an email brought in first counts once the bank reports it, and is filed if the
bank names the same payer (``confirm_emailed_income``).

Runs after every sync over every synced income row not yet read, so rows a
sync added before this existed are triaged on the next sync too. Attribution
stores the payer name it read, so a row is read once.
"""
from __future__ import annotations

import logging
import uuid
from collections.abc import Sequence

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.applicants.applicant import Applicant
from app.models.transactions.transaction import Transaction
from app.repositories.transactions import plaid_transaction_repo
from app.services.transactions.attribution_helpers import get_tenant_roster
from app.services.transactions.attribution_service import (
    confirm_income_by_bank,
    maybe_attribute_payment,
)
from app.services.transactions.bank_payer_name_parser import parse_payer_name

logger = logging.getLogger(__name__)


async def attribute_untriaged_income(db: AsyncSession, *, organization_id: uuid.UUID) -> int:
    """Returns how many rows were filed as a tenant's rent."""
    attributed = 0
    rows = await plaid_transaction_repo.list_untriaged_income(db, organization_id=organization_id)
    roster: dict[uuid.UUID, list[Applicant]] = {}
    for row in rows:
        payer_name = parse_payer_name(row.description)
        if payer_name is None:
            continue
        if row.user_id not in roster:
            roster[row.user_id] = await get_tenant_roster(
                db, organization_id=organization_id, user_id=row.user_id,
            )
        await maybe_attribute_payment(
            db, txn=row, payer_name=payer_name,
            organization_id=organization_id, user_id=row.user_id,
            payer_confirmed_by_bank=True,
            candidates=roster[row.user_id],
        )
        if row.applicant_id is not None:
            attributed += 1
    if attributed:
        logger.info("Filed %d synced payments as rent for org %s", attributed, organization_id)
    return attributed


async def confirm_emailed_income(
    db: AsyncSession, row: Transaction, bank_texts: Sequence[str | None], *, bank_row_counted: bool = False,
) -> None:
    """``row`` was just tied to a bank row that says ``bank_texts``, and which was
    itself counted until it was folded into ``row`` if ``bank_row_counted``."""
    await confirm_income_by_bank(
        db, txn=row, organization_id=row.organization_id,
        bank_payer=next((payer for payer in map(parse_payer_name, bank_texts) if payer), None),
        bank_row_counted=bank_row_counted,
    )
