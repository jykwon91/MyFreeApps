"""Recompute service — derives computed tax form values from source data.

Idempotent: running twice produces the same result (upserts fields, never duplicates).
"""
import logging
import uuid
from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import unit_of_work
from app.models.tax.tax_form_field_source import TaxFormFieldSource
from app.models.tax.tax_return import TaxReturn
from app.core.tags import CATEGORY_TO_SCHEDULE_C
from app.core.tax_constants import (
    SCHEDULE_C_LINE_LABELS,
    SCHEDULE_SE_LABELS,
    SE_STATUTORY_FACTOR,
    SE_TAX_RATE_FULL,
    SE_TAX_RATE_MEDICARE,
    SE_TAX_WAGE_BASE,
)
from app.repositories import (
    activity_repo,
    tax_return_repo,
    transaction_repo,
)
from app.services.tax import tax_validation_service
from app.services.tax.form_1040_aggregation import compute_1040_aggregation
from app.services.tax.form_4562_recompute import compute_form_4562
from app.services.tax.schedule_e_recompute import compute_schedule_e

logger = logging.getLogger(__name__)

SCHEDULE_C_LINE_TO_DB: dict[str, str] = {
    "line_1_gross_receipts":       "line_1",
    "line_8_advertising":          "line_8",
    "line_9_car_truck":            "line_9",
    "line_10_commissions":         "line_10",
    "line_11_contract_labor":      "line_11",
    "line_15_insurance":           "line_15",
    "line_17_legal_professional":  "line_17",
    "line_21_repairs_maintenance": "line_21",
    "line_22_supplies":            "line_22",
    "line_23_taxes_licenses":      "line_23",
    "line_24a_travel":             "line_24a",
    "line_24b_meals":              "line_24b",
    "line_25_utilities":           "line_25",
    "line_27a_other":              "line_27a",
    "line_30_business_use_home":   "line_30",
}

SCHEDULE_C_EXPENSE_LINES = [
    "line_8", "line_9", "line_10", "line_11", "line_15", "line_17",
    "line_21", "line_22", "line_23", "line_24a", "line_24b", "line_25",
    "line_27a", "line_30",
]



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
        forms_updated += await _compute_schedule_c(db, tax_return)
        forms_updated += await _compute_schedule_se(db, tax_return)
        forms_updated += await compute_1040_aggregation(db, tax_return)

        tax_return.needs_recompute = False

    await tax_validation_service.validate_and_store(organization_id, tax_return_id)

    return forms_updated


async def _compute_schedule_c(db: AsyncSession, tax_return: TaxReturn) -> int:
    """Compute Schedule C per self-employment activity from approved, tax-relevant transactions."""
    org_id = tax_return.organization_id
    tax_year = tax_return.tax_year

    activities = await activity_repo.list_active_self_employment(db, org_id)
    if not activities:
        return 0

    activity_ids = [a.id for a in activities]
    txn_rows = await transaction_repo.list_by_activity_ids(db, org_id, tax_year, activity_ids)

    activity_line_totals: dict[uuid.UUID, dict[str, Decimal]] = {}
    activity_line_sources: dict[tuple[uuid.UUID, str], list[tuple[uuid.UUID, Decimal]]] = {}

    for txn in txn_rows:
        sched_c_line = CATEGORY_TO_SCHEDULE_C.get(txn.category)
        if not sched_c_line:
            continue
        db_line = SCHEDULE_C_LINE_TO_DB.get(sched_c_line, sched_c_line)

        if txn.activity_id not in activity_line_totals:
            activity_line_totals[txn.activity_id] = {}
        existing = activity_line_totals[txn.activity_id].get(db_line, Decimal("0"))
        activity_line_totals[txn.activity_id][db_line] = existing + txn.amount

        key = (txn.activity_id, db_line)
        if key not in activity_line_sources:
            activity_line_sources[key] = []
        activity_line_sources[key].append((txn.id, txn.amount))

    activity_labels: dict[uuid.UUID, str] = {a.id: a.label for a in activities}

    forms_updated = 0
    for act_id, line_totals in activity_line_totals.items():
        label = activity_labels.get(act_id, str(act_id))
        act = next((a for a in activities if a.id == act_id), None)
        prop_id = act.property_id if act else None

        instance = await tax_return_repo.upsert_form_instance(
            db, tax_return.id, "schedule_c", "computed",
            property_id=prop_id, instance_label=label,
        )
        forms_updated += 1

        for line_id, line_label in SCHEDULE_C_LINE_LABELS.items():
            if line_id in ("line_28_total_expenses", "line_29_net_profit"):
                continue
            amount = line_totals.get(line_id, Decimal("0"))
            if amount == Decimal("0") and line_id != "line_1":
                continue
            field = await tax_return_repo.upsert_field(
                db, instance.id, line_id,
                line_label,
                value_numeric=amount, is_calculated=True,
            )
            sources = [
                TaxFormFieldSource(
                    field_id=field.id,
                    source_type="transaction",
                    source_id=txn_id,
                    amount=txn_amount,
                )
                for txn_id, txn_amount in activity_line_sources.get((act_id, line_id), [])
            ]
            await tax_return_repo.replace_field_sources(db, field.id, sources)

        total_expenses = sum(
            line_totals.get(line, Decimal("0")) for line in SCHEDULE_C_EXPENSE_LINES
        )
        await tax_return_repo.upsert_field(
            db, instance.id, "line_28_total_expenses",
            SCHEDULE_C_LINE_LABELS["line_28_total_expenses"],
            value_numeric=total_expenses, is_calculated=True,
        )

        gross_receipts = line_totals.get("line_1", Decimal("0"))
        net_profit = gross_receipts - total_expenses
        await tax_return_repo.upsert_field(
            db, instance.id, "line_29_net_profit",
            SCHEDULE_C_LINE_LABELS["line_29_net_profit"],
            value_numeric=net_profit, is_calculated=True,
        )

    return forms_updated


async def _compute_schedule_se(db: AsyncSession, tax_return: TaxReturn) -> int:
    """Compute Schedule SE from Schedule C net profit."""
    all_instances = await tax_return_repo.get_form_instances(db, tax_return.id, "schedule_c")
    if not all_instances:
        return 0

    total_net_profit = Decimal("0")
    for inst in all_instances:
        for f in inst.fields:
            if f.field_id == "line_29_net_profit" and f.value_numeric is not None:
                total_net_profit += f.value_numeric

    if total_net_profit <= Decimal("0"):
        return 0

    net_earnings = (total_net_profit * SE_STATUTORY_FACTOR).quantize(Decimal("0.01"))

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
