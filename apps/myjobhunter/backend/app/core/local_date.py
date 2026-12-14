"""The calendar day it is where a user is."""
from __future__ import annotations

import logging
from datetime import date, datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

logger = logging.getLogger(__name__)


def date_in_zone(moment: datetime, zone_name: str | None) -> date:
    """``moment``'s day in the named IANA zone; the UTC day when there is none or it's unknown."""
    if zone_name:
        try:
            return moment.astimezone(ZoneInfo(zone_name)).date()
        except (ZoneInfoNotFoundError, ValueError):
            logger.warning("Unknown profile timezone %r; using UTC", zone_name)
    return moment.astimezone(timezone.utc).date()
