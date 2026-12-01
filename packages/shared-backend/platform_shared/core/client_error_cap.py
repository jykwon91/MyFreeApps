"""The app-wide caps on stored error reports.

A report that would pass an hourly cap is refused. At the signed-out row
ceiling a signed-out report is still stored: the oldest signed-out reports make
room for it.
"""
from __future__ import annotations

from enum import StrEnum


class ClientErrorCap(StrEnum):
    SIGNED_IN_HOURLY = "signed_in_hourly"
    SIGNED_OUT_HOURLY = "signed_out_hourly"
    SIGNED_OUT_ROWS = "signed_out_rows"
