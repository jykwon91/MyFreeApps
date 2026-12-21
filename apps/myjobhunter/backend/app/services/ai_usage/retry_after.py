from datetime import datetime, timedelta


def seconds_until_utc_midnight(now: datetime) -> int:
    """Whole seconds from ``now`` (tz-aware, UTC) to the next 00:00 UTC; at least 1."""
    tomorrow = (now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    return max(1, int((tomorrow - now).total_seconds()))
