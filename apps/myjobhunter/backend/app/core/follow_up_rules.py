"""When to follow up with a person, by where outreach to them stands."""
from __future__ import annotations

from datetime import date, timedelta

from app.core.enums import PersonStatus

_DAYS_UNTIL_FOLLOW_UP = {PersonStatus.REQUESTED: 7, PersonStatus.MESSAGED: 5}


def follow_up_changes(status: str, today: date) -> dict[str, date | None]:
    """What a move to ``status`` does to ``next_follow_up_on``; empty when it keeps it."""
    if status == PersonStatus.CLOSED:
        return {"next_follow_up_on": None}
    days = _DAYS_UNTIL_FOLLOW_UP.get(status)
    if days is None:
        return {}
    return {"next_follow_up_on": today + timedelta(days=days)}


def is_follow_up_due(status: str, next_follow_up_on: date | None, today: date) -> bool:
    if next_follow_up_on is None or status == PersonStatus.CLOSED:
        return False
    return next_follow_up_on <= today
