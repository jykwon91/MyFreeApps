"""Derives Schedule C, one form per self-employment activity, from approved, tax-relevant transactions."""
import uuid
from collections import defaultdict
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.tags import CATEGORY_TO_SCHEDULE_C
from app.core.tax_constants import MEALS_DEDUCTIBLE_SHARE, SCHEDULE_C_LINE_LABELS
from app.models.tax.tax_form_field_source import TaxFormFieldSource
from app.models.tax.tax_form_instance import TaxFormInstance
from app.models.tax.tax_return import TaxReturn
from app.repositories import activity_repo, tax_return_repo, transaction_repo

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

GROSS_RECEIPTS_LINE = "line_1"
MEALS_LINE = "line_24b"
TOTAL_EXPENSES_LINE = "line_28_total_expenses"
NET_PROFIT_LINE = "line_29_net_profit"
EXPENSE_LINES = [line for line in SCHEDULE_C_LINE_TO_DB.values() if line != GROSS_RECEIPTS_LINE]

# (transaction id, amount) behind each line.
LineSources = dict[str, list[tuple[uuid.UUID, Decimal]]]


async def compute_schedule_c(db: AsyncSession, tax_return: TaxReturn) -> int:
    """Write each business's Schedule C. Returns the number of forms written.

    Each form belongs to its activity, so two businesses never share one. A form
    whose transactions, or whose activity, are gone is zeroed (bar any override).
    Totals are built from what each line ends up saying, so an overridden line
    carries through to net profit.
    """
    org_id = tax_return.organization_id
    activities = await activity_repo.list_self_employment(db, org_id)
    labels = {a.id: a.label for a in activities}
    properties = {a.id: a.property_id for a in activities}

    sources: dict[uuid.UUID, LineSources] = {}
    for txn in await transaction_repo.list_by_activity_ids(db, org_id, tax_return.tax_year, list(labels)):
        line = CATEGORY_TO_SCHEDULE_C.get(txn.category)
        if line is None:
            continue
        sources.setdefault(txn.activity_id, defaultdict(list))[SCHEDULE_C_LINE_TO_DB[line]].append(
            (txn.id, txn.amount),
        )

    forms_written = 0
    written: set[uuid.UUID] = set()
    saved = [
        i for i in await tax_return_repo.get_form_instances(db, tax_return.id, "schedule_c")
        if i.source_type == "computed"
    ]
    saved_lines = {i.id: {f.field_id for f in i.fields} for i in saved}
    for activity_id in sources:
        instance = await tax_return_repo.upsert_form_instance(
            db, tax_return.id, "schedule_c", "computed",
            property_id=properties[activity_id], activity_id=activity_id, instance_label=labels[activity_id],
        )
        await _write_lines(db, instance, sources[activity_id], saved_lines.get(instance.id, set()))
        written.add(instance.id)
        forms_written += 1

    for instance in saved:
        if instance.id not in written:
            await _write_lines(db, instance, {}, saved_lines[instance.id])
            forms_written += 1

    return forms_written


async def _write_lines(
    db: AsyncSession, instance: TaxFormInstance, sources: LineSources, saved_lines: set[str],
) -> None:
    """Write every line, zero where a saved line has nothing behind it any more, and the totals."""
    stated: dict[str, Decimal] = {}
    for line_id in (GROSS_RECEIPTS_LINE, *EXPENSE_LINES):
        behind_it = sources.get(line_id, [])
        amount = sum((a for _, a in behind_it), Decimal("0"))
        if amount == 0 and line_id != GROSS_RECEIPTS_LINE and line_id not in saved_lines:
            continue
        if line_id == MEALS_LINE:
            amount = (amount * MEALS_DEDUCTIBLE_SHARE).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        field = await tax_return_repo.upsert_field(
            db, instance.id, line_id, SCHEDULE_C_LINE_LABELS[line_id], value_numeric=amount, is_calculated=True,
        )
        stated[line_id] = field.value_numeric or Decimal("0")
        await tax_return_repo.replace_field_sources(db, field.id, [
            TaxFormFieldSource(field_id=field.id, source_type="transaction", source_id=txn_id, amount=txn_amount)
            for txn_id, txn_amount in behind_it
        ])

    expenses = await tax_return_repo.upsert_field(
        db, instance.id, TOTAL_EXPENSES_LINE, SCHEDULE_C_LINE_LABELS[TOTAL_EXPENSES_LINE],
        value_numeric=sum((stated.get(line, Decimal("0")) for line in EXPENSE_LINES), Decimal("0")),
        is_calculated=True,
    )
    await tax_return_repo.upsert_field(
        db, instance.id, NET_PROFIT_LINE, SCHEDULE_C_LINE_LABELS[NET_PROFIT_LINE],
        value_numeric=stated[GROSS_RECEIPTS_LINE] - (expenses.value_numeric or Decimal("0")), is_calculated=True,
    )
