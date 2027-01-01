"""Recompute service — derives computed tax form values from source data.

Idempotent: running twice produces the same result (upserts fields, never duplicates).
"""
import logging
import uuid
from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import unit_of_work
from app.models.tax.tax_return import TaxReturn
from app.core.tax_constants import (
    SCHEDULE_SE_LABELS,
    SE_STATUTORY_FACTOR,
    SE_TAX_RATE_FULL,
    SE_TAX_RATE_MEDICARE,
    SE_TAX_WAGE_BASE,
)
from app.repositories import tax_return_repo
from app.services.tax import tax_validation_service
from app.services.tax.form_1040_aggregation import compute_1040_aggregation
from app.services.tax.form_4562_recompute import compute_form_4562
from app.services.tax.schedule_c_recompute import NET_PROFIT_LINE, compute_schedule_c
from app.services.tax.schedule_e_recompute import compute_schedule_e

logger = logging.getLogger(__name__)


async def recompute(
    organization_id: uuid.UUID, tax_return_id: uuid.UUID
) -> int:
    """Recompute all derived form values for a tax return.

    Returns the number of form instances updated.
    """
    async with unit_of_work() as db:
        tax_return = await tax_return_repo.get_by_id(db, tax_return_id, organization_id)
        if not tax_return:
            raise LookupError("Tax return not found")

        depreciation = await compute_form_4562(db, tax_return)
        forms_updated = len(depreciation)
        forms_updated += await compute_schedule_e(db, tax_return, depreciation)
        forms_updated += await compute_schedule_c(db, tax_return)
        forms_updated += await _compute_schedule_se(db, tax_return)
        forms_updated += await compute_1040_aggregation(db, tax_return)

        tax_return.needs_recompute = False

    await tax_validation_service.validate_and_store(organization_id, tax_return_id)

    return forms_updated


async def _compute_schedule_se(db: AsyncSession, tax_return: TaxReturn) -> int:
    """Compute Schedule SE from Schedule C net profit."""
    all_instances = await tax_return_repo.get_form_instances(db, tax_return.id, "schedule_c")
    if not all_instances:
        return 0

    total_net_profit = Decimal("0")
    for inst in all_instances:
        for f in inst.fields:
            if f.field_id == NET_PROFIT_LINE and f.value_numeric is not None:
                total_net_profit += f.value_numeric

    # A business with no profit owes none, but a figure already on the form has to be cleared.
    if total_net_profit <= Decimal("0") and not await tax_return_repo.get_form_instances(
        db, tax_return.id, "schedule_se",
    ):
        return 0

    net_earnings = (max(total_net_profit, Decimal("0")) * SE_STATUTORY_FACTOR).quantize(Decimal("0.01"))

    wage_base = SE_TAX_WAGE_BASE.get(tax_return.tax_year)
    if wage_base is None:
        latest_year = max(SE_TAX_WAGE_BASE)
        wage_base = SE_TAX_WAGE_BASE[latest_year]
        logger.warning(
            "SE tax wage base not configured for %d; using %d value ($%s)",
            tax_return.tax_year, latest_year, wage_base,
        )

    if net_earnings <= wage_base:
        se_tax = (net_earnings * SE_TAX_RATE_FULL).quantize(Decimal("0.01"))
    else:
        se_tax_base = (wage_base * SE_TAX_RATE_FULL).quantize(Decimal("0.01"))
        se_tax_excess = ((net_earnings - wage_base) * SE_TAX_RATE_MEDICARE).quantize(Decimal("0.01"))
        se_tax = se_tax_base + se_tax_excess

    deductible_half = (se_tax / 2).quantize(Decimal("0.01"))

    instance = await tax_return_repo.upsert_form_instance(
        db, tax_return.id, "schedule_se", "computed",
        instance_label="Schedule SE",
    )

    await tax_return_repo.upsert_field(
        db, instance.id, "net_earnings",
        SCHEDULE_SE_LABELS["net_earnings"],
        value_numeric=net_earnings, is_calculated=True,
    )
    await tax_return_repo.upsert_field(
        db, instance.id, "se_tax",
        SCHEDULE_SE_LABELS["se_tax"],
        value_numeric=se_tax, is_calculated=True,
    )
    await tax_return_repo.upsert_field(
        db, instance.id, "deductible_half",
        SCHEDULE_SE_LABELS["deductible_half"],
        value_numeric=deductible_half, is_calculated=True,
    )

    return 1
