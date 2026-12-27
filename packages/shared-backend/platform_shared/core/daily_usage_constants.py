"""Retention for ``daily_usage_counters``."""
from __future__ import annotations

from typing import Final

# Nothing reads a counter past yesterday (the spend reconciliation compares
# yesterday's), so a week keeps every live row with room to inspect a bad day.
DAILY_USAGE_RETENTION_DAYS: Final = 7
