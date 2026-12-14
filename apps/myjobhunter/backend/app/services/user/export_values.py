"""How the account export writes values JSON has no type for."""
from datetime import date, datetime


def iso(value: datetime | date | None) -> str | None:
    return value.isoformat() if value else None


def opt_str(value: object | None) -> str | None:
    return str(value) if value is not None else None
