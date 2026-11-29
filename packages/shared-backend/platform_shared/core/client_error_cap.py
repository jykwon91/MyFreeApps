"""The app-wide caps on stored error reports. A report that would pass one is refused."""
from __future__ import annotations

from enum import StrEnum


class ClientErrorCap(StrEnum):
    SIGNED_IN_HOURLY = "signed_in_hourly"
    SIGNED_OUT_HOURLY = "signed_out_hourly"
    SIGNED_OUT_ROWS = "signed_out_rows"
