from typing import TypedDict


class AdvisorScheduleEEntry(TypedDict):
    property_id: str | None
    property_label: str | None  # the property's advisor name, never its address
    fields: dict[str, float]
