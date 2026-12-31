"""A moment with a time zone: a naive timestamp is refused, since the phone's clock zone is not the server's."""
from datetime import datetime
from typing import Annotated

from pydantic import AfterValidator


def _require_timezone(moment: datetime) -> datetime:
    if moment.tzinfo is None or moment.utcoffset() is None:
        raise ValueError("must include a time zone offset")
    return moment


AwareDatetime = Annotated[datetime, AfterValidator(_require_timezone)]
