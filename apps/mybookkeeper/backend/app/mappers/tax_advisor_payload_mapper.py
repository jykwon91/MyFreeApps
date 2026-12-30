"""Maps stored tax data to what the tax advisor sends to Claude.

Everything that leaves for the AI provider passes through here so personal
identifiers never do: SSN/TIN/EIN fields are dropped (no advisor rule reads
them), free text is scrubbed of SSN/TIN shapes, and a street address is cut
down to city, state and ZIP.
"""
from collections.abc import Iterable

from app.core.address_utils import location_without_street
from app.core.pii import PII_FIELD_IDS, mask_pii
from app.models.properties.property import Property
from app.models.tax.tax_form_field import TaxFormField
from app.models.tax.tax_form_instance import TaxFormInstance
from app.models.transactions.transaction import Transaction
from app.schemas.tax.advisor_payload.known_issue import AdvisorKnownIssue
from app.schemas.tax.advisor_payload.property_data import AdvisorPropertyData
from app.schemas.tax.advisor_payload.tax_form_entry import AdvisorTaxFormEntry
from app.schemas.tax.advisor_payload.unassigned_expense import AdvisorUnassignedExpense


def scrub_text(value: str | None) -> str | None:
    """Rewrite SSN/TIN-shaped runs in free text; other text is unchanged."""
    if value is None:
        return None
    scrubbed = mask_pii("free_text", value)
    return scrubbed if isinstance(scrubbed, str) else value


def to_property_data(prop: Property) -> AdvisorPropertyData:
    return AdvisorPropertyData(
        id=str(prop.id),
        name=scrub_text(prop.name) or "",
        location=scrub_text(location_without_street(prop.address)),
        type=prop.type.value if prop.type else None,
        purchase_price=float(prop.purchase_price) if prop.purchase_price else None,
        land_value=float(prop.land_value) if prop.land_value else None,
        date_placed_in_service=(
            str(prop.date_placed_in_service) if prop.date_placed_in_service else None
        ),
        property_class=prop.property_class,
        personal_use_days=prop.personal_use_days,
    )


def to_unassigned_expense(txn: Transaction) -> AdvisorUnassignedExpense:
    return AdvisorUnassignedExpense(
        id=str(txn.id),
        date=str(txn.transaction_date),
        vendor=scrub_text(txn.vendor),
        amount=float(txn.amount),
        category=txn.category,
        description=scrub_text(txn.description),
        is_capital_improvement=txn.is_capital_improvement,
    )


def _to_field_value(field: TaxFormField) -> float | str | bool | None:
    if field.value_numeric is not None:
        return float(field.value_numeric)
    if field.value_text is not None:
        return scrub_text(field.value_text)
    return field.value_boolean


def to_form_fields(fields: Iterable[TaxFormField]) -> dict[str, float | str | bool]:
    values: dict[str, float | str | bool] = {}
    for field in fields:
        if field.field_id in PII_FIELD_IDS:
            continue
        value = _to_field_value(field)
        if value is not None:
            values[field.field_id] = value
    return values


def to_tax_form_entry(inst: TaxFormInstance) -> AdvisorTaxFormEntry:
    return AdvisorTaxFormEntry(
        form_name=inst.form_name,
        instance_label=scrub_text(inst.instance_label),
        issuer_name=scrub_text(inst.issuer_name),
        property_id=str(inst.property_id) if inst.property_id else None,
        fields=to_form_fields(inst.fields),
    )


def to_known_issue(
    severity: str, form_name: str, field_id: str | None, message: str,
) -> AdvisorKnownIssue:
    return AdvisorKnownIssue(
        severity=severity,
        form_name=form_name,
        field_id=field_id,
        message=scrub_text(message) or "",
    )
