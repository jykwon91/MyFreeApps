"""An IANA time zone name (``America/Chicago``)."""
from typing import Annotated
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import AfterValidator, Field

from app.core.food_log_constants import LOCAL_TZ_MAX_LENGTH


def _known_zone(name: str) -> str:
    try:
        ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError, OSError) as exc:
        raise ValueError("must be an IANA time zone name such as America/Chicago") from exc
    return name


IanaZone = Annotated[str, Field(min_length=1, max_length=LOCAL_TZ_MAX_LENGTH), AfterValidator(_known_zone)]
