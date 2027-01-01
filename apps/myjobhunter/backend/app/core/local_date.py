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
            # The name is user-supplied: say it was unknown, never what it was.
            logger.warning("Unknown profile timezone; using UTC")
    return moment.astimezone(timezone.utc).date()
