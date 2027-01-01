from typing import TypedDict


class AdvisorPropertyData(TypedDict):
    id: str
    name: str
    is_active: bool  # False once deactivated; its figures are still on the return
    location: str | None  # city/state/ZIP only, never the street
    type: str | None
    purchase_price: float | None
    land_value: float | None
    date_placed_in_service: str | None
    property_class: str | None
    personal_use_days: int | None
