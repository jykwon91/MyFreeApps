from typing import TypedDict


class AdvisorKnownIssue(TypedDict):
    severity: str
    form_name: str
    field_id: str | None
    message: str
