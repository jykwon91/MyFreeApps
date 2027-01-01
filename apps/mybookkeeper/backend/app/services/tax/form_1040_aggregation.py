"""Carries totals from the source forms to Schedule B, Schedule 1 and the 1040."""
import uuid
from decimal import Decimal

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.tax.tax_form_instance import TaxFormInstance
from app.models.tax.tax_return import TaxReturn
from app.repositories import tax_return_repo
from app.services.tax.schedule_c_recompute import NET_PROFIT_LINE

FORM_LABELS: dict[str, str] = {
    "1040": "Form 1040",
    "schedule_1": "Schedule 1",
    "schedule_b": "Schedule B",
}


class _Totals:
    """What each form says, summed across its instances, and the lines written from it."""

    def __init__(self, db: AsyncSession, tax_return_id: uuid.UUID, instances: list[TaxFormInstance]) -> None:
        self._db = db
        self._tax_return_id = tax_return_id
        self._amounts: dict[tuple[str, str], Decimal] = {}
        self._saved: set[tuple[str, str]] = set()
        self.forms_written: set[str] = set()
        for instance in instances:
            for field in instance.fields:
                key = (instance.form_name, field.field_id)
                if instance.source_type == "computed":
                    self._saved.add(key)
                if field.value_numeric is not None:
                    self._amounts[key] = self._amounts.get(key, Decimal("0")) + field.value_numeric

    def of(self, form_name: str, *field_ids: str) -> Decimal:
        return sum((self._amounts.get((form_name, f), Decimal("0")) for f in field_ids), Decimal("0"))

    def has(self, form_name: str, field_id: str) -> bool:
        return (form_name, field_id) in self._amounts

    async def write(
        self, form_name: str, field_id: str, label: str, amount: Decimal, *, always: bool = False,
    ) -> Decimal:
        """Write a line and return what it ends up saying, which an override can change.

        A zero is written only over an earlier figure (or when ``always``): a line
        nothing feeds stays off the form, but one whose source is gone goes back to zero.
        """
        if amount == 0 and not always and (form_name, field_id) not in self._saved:
            return amount
        instance = await tax_return_repo.upsert_form_instance(
            self._db, self._tax_return_id, form_name, "computed", instance_label=FORM_LABELS[form_name],
        )
        self.forms_written.add(form_name)
        field = await tax_return_repo.upsert_field(
            self._db, instance.id, field_id, label, value_numeric=amount, is_calculated=True,
        )
        return field.value_numeric or Decimal("0")


async def compute_1040_aggregation(db: AsyncSession, tax_return: TaxReturn) -> int:
    """Aggregate source form fields into 1040 and intermediate schedule fields. Returns forms written."""
    instances = await tax_return_repo.get_all_form_instances(db, tax_return.id)
    totals = _Totals(db, tax_return.id, list(instances))

    await totals.write("1040", "line_1a", "Wages, salaries, tips", totals.of("w2", "box_1"))
    await totals.write("1040", "line_25a", "Federal income tax withheld from W-2", totals.of("w2", "box_2"))

    # Box 3 is Treasury interest: taxable, and not included in box 1.
    interest = await totals.write(
        "schedule_b", "line_4", "Total interest income", totals.of("1099_int", "box_1", "box_3"),
    )
    await totals.write("1040", "line_2b", "Taxable interest", interest)

    dividends = await totals.write(
        "schedule_b", "line_6", "Total ordinary dividends", totals.of("1099_div", "box_1a"),
    )
    await totals.write("1040", "line_3b", "Ordinary dividends", dividends)

    # Schedule E's total is written even at zero: a rental that breaks even is a figure.
    has_rentals = totals.has("schedule_e", "line_26")
    rental = await totals.write(
        "schedule_1", "line_5", "Rental real estate, royalties, partnerships, S corps, trusts",
        totals.of("schedule_e", "line_26"), always=has_rentals,
    )
    business = await totals.write(
        "schedule_1", "line_3", "Business income or (loss)", totals.of("schedule_c", NET_PROFIT_LINE),
    )
    # Line 10 is lines 3 and 5 (simplified: other lines would add here).
    additional_income = await totals.write(
        "schedule_1", "line_10", "Total income adjustments", business + rental, always=has_rentals,
    )
    await totals.write(
        "1040", "line_8", "Other income from Schedule 1, line 10", additional_income, always=has_rentals,
    )

    await totals.write(
        "schedule_1", "line_15", "Deductible part of self-employment tax",
        totals.of("schedule_se", "deductible_half"),
    )
    return len(totals.forms_written)
