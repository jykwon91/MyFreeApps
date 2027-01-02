"""The 429 a spent day of AI calls answers with."""
import math
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException

from app.core.daily_cap_messages import DAILY_CAP_REACHED_DETAIL


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def seconds_until_utc_midnight(now: datetime) -> int:
    """Seconds from ``now`` to the next 00:00 UTC, rounded up (a full day exactly at midnight)."""
    now = now.astimezone(timezone.utc)
    next_midnight = datetime.combine(now.date() + timedelta(days=1), datetime.min.time(), tzinfo=timezone.utc)
    return math.ceil((next_midnight - now).total_seconds())


def daily_cap_refused() -> HTTPException:
    """429 with the code and message, and ``Retry-After`` set to the seconds until the day's counters reset."""
    return HTTPException(
        status_code=429,
        detail=DAILY_CAP_REACHED_DETAIL,
        headers={"Retry-After": str(seconds_until_utc_midnight(_utc_now()))},
    )
