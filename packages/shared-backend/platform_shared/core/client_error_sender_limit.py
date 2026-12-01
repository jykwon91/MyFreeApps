"""Each sender's own limit on error reports: per user signed in, per client network signed out (``ClientErrorLimits``).

The values differ from ``ClientErrorCap``'s: both key the same once-a-window warnings.
"""
from __future__ import annotations

from enum import StrEnum


class ClientErrorSenderLimit(StrEnum):
    SIGNED_IN = "signed_in_sender"
    SIGNED_OUT = "signed_out_sender"
