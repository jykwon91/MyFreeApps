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
from functools import lru_cache

from app.core.address_utils import (
    address_regex,
    has_several_words,
    location_without_street,
    normalized_address,
    street_parts,
)
from app.core.pii import PII_FIELD_IDS, redact_identifiers
from app.core.property_labels import property_labels, stable_order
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

_HOUSE_NUMBER_THEN_WORD = re.compile(r"(?<!\w)\d+\s+[A-Za-z]")
_SHARED_STREET_NAME = "a property address"
_FALLBACK_LABEL = "Address-named property {number}"


@lru_cache(maxsize=2048)
def _own_pattern(text: str) -> re.Pattern[str] | None:
    source = address_regex(text)
    return re.compile(source, re.IGNORECASE) if source is not None else None


@lru_cache(maxsize=128)
def _combined_pattern(old_texts: tuple[str, ...]) -> re.Pattern[str]:
    """One pattern for all the texts, longest first, so a single pass finds each
    and nothing it writes is searched again."""
    alternatives = [
        f"(?P<r{index}>{address_regex(text)})" for index, text in enumerate(old_texts)
    ]
    return re.compile("|".join(alternatives), re.IGNORECASE)


def scrub_text(value: str | None, replacements: TextReplacements = ()) -> str | None:
    """Replace each property address/name by its advisor name in one pass, then
    redact identifier shapes. Fails closed: the result is always redacted.

    Each text is first looked for on its own, and only those present are
    combined: one alternation of every property's addresses is slow on long text."""
    if value is None:
        return None
    present = [
        (old, new) for old, new in replacements
        if (own := _own_pattern(old)) is not None and own.search(value)
    ]
    if present:
        pattern = _combined_pattern(tuple(old for old, _ in present))
        value = pattern.sub(
            lambda match: present[int(match.lastgroup[1:])][1], value,  # type: ignore[index]
        )
    return redact_identifiers(value)


def _name_is_street(prop: Property) -> bool:
    """True when the name carries a street address: a house number followed by
    a word anywhere in it, or any street line of the property's address."""
    name = prop.name or ""
    if _HOUSE_NUMBER_THEN_WORD.search(name):
        return True
    for street in street_parts(prop.address):
        source = address_regex(street)
        if source is not None and re.search(source, name, re.IGNORECASE):
            return True
    return False


def _collides(alias: str, names: Iterable[str]) -> bool:
    """True when ``alias`` appears as whole words anywhere in one of the names."""
    pattern = re.compile(rf"(?<!\w){re.escape(alias)}(?!\w)", re.IGNORECASE)
    return any(pattern.search(name) for name in names)


def advisor_property_names(properties: Sequence[Property]) -> dict[uuid.UUID, str]:
    """Each property's name for the advisor: its own, or ``Property N`` (N is its
    place among all the organization's properties ordered by id; savings numbers
    the active ones it is given the same way) when its name carries a
    street address. An alias that is, or starts, another property's name would
    be restored to the wrong property, so it gets a different label instead."""
    labels = property_labels(properties)
    street_named = {prop.id for prop in properties if _name_is_street(prop)}
    plain_names = [
        redact_identifiers(prop.name or "") for prop in properties if prop.id not in street_named
    ]
    names: dict[uuid.UUID, str] = {}
    for number, prop in enumerate(stable_order(properties), start=1):
        if prop.id not in street_named:
            names[prop.id] = redact_identifiers(prop.name or "")
            continue
        alias = labels[prop.id]
        if _collides(alias, plain_names):
            alias = _FALLBACK_LABEL.format(number=number)
        names[prop.id] = alias
    return names


def property_text_replacements(
    properties: Sequence[Property], names: dict[uuid.UUID, str],
) -> TextReplacements:
    """Address text to its property's advisor name, longest first so a full
    address goes before its street line. A street shared by several properties
    (units at one address) gets one neutral name, not a unit's."""
    owners: dict[str, set[uuid.UUID]] = {}
    for prop in properties:
        for text in (prop.address, *street_parts(prop.address)):
            if text and has_several_words(text):
                owners.setdefault(normalized_address(text), set()).add(prop.id)
    pairs: dict[str, tuple[str, str]] = {}
    for prop in properties:
        advisor_name = names[prop.id]
        for text in (prop.address, *street_parts(prop.address)):
            if text and has_several_words(text):
                key = normalized_address(text)
                shared = len(owners[key]) > 1
                pairs[key] = (text, _SHARED_STREET_NAME if shared else advisor_name)
        if advisor_name != prop.name and prop.name and has_several_words(prop.name):
            key = normalized_address(prop.name)
            if pairs.get(key, ("", ""))[1] != _SHARED_STREET_NAME:
                pairs[key] = (prop.name, advisor_name)
    ordered = sorted(pairs.values(), key=lambda pair: len(pair[0]), reverse=True)
    return tuple(ordered)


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
            text = re.sub(rf"(?<!\w){re.escape(alias)}(?!\w)", lambda _m, name=name: name, text)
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
        is_active=prop.is_active,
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
