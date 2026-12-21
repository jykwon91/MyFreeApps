from datetime import datetime, timedelta


def seconds_until_utc_midnight(now: datetime) -> int:
    """Whole seconds from ``now`` (tz-aware, UTC) to the next 00:00 UTC; at least 1."""
    tomorrow = (now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    return max(1, int((tomorrow - now).total_seconds()))


def format_duration(seconds: int) -> str:
    """``5h 12m``, or ``7m`` under an hour (never less than 1m)."""
    hours, remainder = divmod(seconds, 3600)
    minutes = remainder // 60
    if hours:
        return f"{hours}h {minutes}m"
    return f"{max(minutes, 1)}m"
