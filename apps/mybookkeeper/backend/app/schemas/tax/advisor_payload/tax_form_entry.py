from typing import TypedDict


class AdvisorTaxFormEntry(TypedDict):
    form_name: str
    instance_label: str | None
    issuer_name: str | None
    property_id: str | None
    fields: dict[str, float | str | bool]
