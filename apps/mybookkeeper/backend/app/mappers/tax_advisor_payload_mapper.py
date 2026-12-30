"""Maps stored tax data to what the tax advisor sends to Claude.

Every section of the advisor's payload built from stored data passes through
here, so personal identifiers never leave:

- form boxes are an allow list: only boxes defined for the form, minus the ones
  that hold an identifier or an address, and never a ``PII_FIELD_IDS`` field;
- free text has every SSN/EIN/account-number/email/phone shape redacted;
- a property goes by its name, or by ``Property N`` when its name is a street
  address, and its full address and street part are replaced by that name
  wherever they appear in text; the address itself becomes city, state, ZIP.
"""
import re
import uuid
from collections.abc import Iterable, Sequence

from app.core.address_utils import location_without_street
from app.core.pii import PII_FIELD_IDS, redact_identifiers
from app.core.tax_advisor_excluded_fields import ADVISOR_EXCLUDED_FIELD_IDS
from app.core.tax_form_fields import TAX_FORM_FIELD_DEFINITIONS
from app.models.properties.property import Property
from app.models.tax.tax_form_field import TaxFormField
from app.models.tax.tax_form_instance import TaxFormInstance
from app.models.transactions.transaction import Transaction
from app.schemas.tax.advisor_payload.known_issue import AdvisorKnownIssue
from app.schemas.tax.advisor_payload.property_data import AdvisorPropertyData
from app.schemas.tax.advisor_payload.schedule_e_entry import AdvisorScheduleEEntry
from app.schemas.tax.advisor_payload.tax_form_entry import AdvisorTaxFormEntry
from app.schemas.tax.advisor_payload.text_replacements import TextReplacements
from app.schemas.tax.advisor_payload.unassigned_expense import AdvisorUnassignedExpense
from app.schemas.tax.tax_advisor import TaxAdvisorResponse, TaxSuggestion

_STARTS_WITH_HOUSE_NUMBER = re.compile(r"^\s*\d+\s+\S")
_ALIAS_PREFIX = "Property"


def scrub_text(value: str | None, replacements: TextReplacements = ()) -> str | None:
    """Replace each property address/name by its advisor name, then redact
    identifier shapes. Fails closed: the result is always redacted."""
    if value is None:
        return None
    for old, new in replacements:
        value = re.sub(re.escape(old), lambda _match, new=new: new, value, flags=re.IGNORECASE)
    return redact_identifiers(value)


def _street_parts(address: str | None) -> list[str]:
    """The street line(s) of an address: its segments that start with a house
    number, or its first segment when none does (``"Test Plaza, Austin, TX"``)."""
    segments = [segment.strip() for segment in (address or "").split(",") if segment.strip()]
    numbered = [segment for segment in segments if _STARTS_WITH_HOUSE_NUMBER.match(segment)]
    return numbered or segments[:1]


def _name_is_street(prop: Property) -> bool:
    name = (prop.name or "").strip().lower()
    if _STARTS_WITH_HOUSE_NUMBER.match(name):
        return True
    return name in {street.lower() for street in _street_parts(prop.address)}


def advisor_property_names(properties: Sequence[Property]) -> dict[uuid.UUID, str]:
    """Each property's name for the advisor: its own, or ``Property N`` (N is its
    place when ordered by id) when its name is a street address."""
    names: dict[uuid.UUID, str] = {}
    for position, prop in enumerate(sorted(properties, key=lambda p: str(p.id)), start=1):
        if _name_is_street(prop):
            names[prop.id] = f"{_ALIAS_PREFIX} {position}"
        else:
            names[prop.id] = redact_identifiers(prop.name or "")
    return names


def property_text_replacements(
    properties: Sequence[Property], names: dict[uuid.UUID, str],
) -> TextReplacements:
    """Longest first, so a full address is replaced before its street part."""
    pairs: list[tuple[str, str]] = []
    for prop in properties:
        advisor_name = names[prop.id]
        for text in (prop.address, *_street_parts(prop.address)):
            if text:
                pairs.append((text, advisor_name))
        if advisor_name != prop.name and prop.name:
            pairs.append((prop.name, advisor_name))
    return tuple(sorted(pairs, key=lambda pair: len(pair[0]), reverse=True))


def alias_to_name(
    properties: Sequence[Property], names: dict[uuid.UUID, str],
) -> dict[str, str]:
    """Advisor alias back to the property's real name, for the advisor's reply."""
    return {names[p.id]: p.name for p in properties if names[p.id] != p.name and p.name}


def restore_property_names(
    response: TaxAdvisorResponse, aliases: dict[str, str],
) -> TaxAdvisorResponse:
    """The advisor's reply with each ``Property N`` alias swapped for the name."""
    if not aliases:
        return response

    def restore(text: str) -> str:
        for alias, name in aliases.items():
            text = re.sub(rf"\b{re.escape(alias)}\b", lambda _m, name=name: name, text)
        return text

    def restore_suggestion(s: TaxSuggestion) -> TaxSuggestion:
        return s.model_copy(update={
            "title": restore(s.title),
            "description": restore(s.description),
            "action": restore(s.action),
            "affected_properties": (
                [restore(p) for p in s.affected_properties]
                if s.affected_properties is not None else None
            ),
        })

    return response.model_copy(
        update={"suggestions": [restore_suggestion(s) for s in response.suggestions]},
    )


def to_property_data(prop: Property, advisor_name: str) -> AdvisorPropertyData:
    return AdvisorPropertyData(
        id=str(prop.id),
        name=advisor_name,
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


def to_unassigned_expense(
    txn: Transaction, replacements: TextReplacements,
) -> AdvisorUnassignedExpense:
    return AdvisorUnassignedExpense(
        id=str(txn.id),
        date=str(txn.transaction_date),
        vendor=scrub_text(txn.vendor, replacements),
        amount=float(txn.amount),
        category=txn.category,
        description=scrub_text(txn.description, replacements),
        is_capital_improvement=txn.is_capital_improvement,
    )


def to_schedule_e_entry(
    inst: TaxFormInstance, names: dict[uuid.UUID, str],
) -> AdvisorScheduleEEntry:
    return AdvisorScheduleEEntry(
        property_id=str(inst.property_id) if inst.property_id else None,
        property_label=names.get(inst.property_id) if inst.property_id else None,
        fields={
            f.field_id: float(f.value_numeric)
            for f in inst.fields
            if f.value_numeric is not None
        },
    )


def _allowed_field_ids(form_name: str) -> frozenset[str]:
    defined = {field_id for field_id, _ in TAX_FORM_FIELD_DEFINITIONS.get(form_name, [])}
    excluded = ADVISOR_EXCLUDED_FIELD_IDS.get(form_name, frozenset())
    return frozenset(defined - excluded - PII_FIELD_IDS)


def _to_field_value(
    field: TaxFormField, replacements: TextReplacements,
) -> float | str | bool | None:
    if field.value_numeric is not None:
        return float(field.value_numeric)
    if field.value_text is not None:
        return scrub_text(field.value_text, replacements)
    return field.value_boolean


def to_form_fields(
    form_name: str, fields: Iterable[TaxFormField], replacements: TextReplacements = (),
) -> dict[str, float | str | bool]:
    allowed = _allowed_field_ids(form_name)
    values: dict[str, float | str | bool] = {}
    for field in fields:
        if field.field_id not in allowed:
            continue
        value = _to_field_value(field, replacements)
        if value is not None:
            values[field.field_id] = value
    return values


def to_tax_form_entry(
    inst: TaxFormInstance, replacements: TextReplacements,
) -> AdvisorTaxFormEntry:
    return AdvisorTaxFormEntry(
        form_name=inst.form_name,
        instance_label=scrub_text(inst.instance_label, replacements),
        issuer_name=scrub_text(inst.issuer_name, replacements),
        property_id=str(inst.property_id) if inst.property_id else None,
        fields=to_form_fields(inst.form_name, inst.fields, replacements),
    )


def to_known_issue(
    severity: str, form_name: str, field_id: str | None, message: str,
    replacements: TextReplacements,
) -> AdvisorKnownIssue:
    return AdvisorKnownIssue(
        severity=severity,
        form_name=form_name,
        field_id=field_id,
        message=scrub_text(message, replacements) or "",
    )
