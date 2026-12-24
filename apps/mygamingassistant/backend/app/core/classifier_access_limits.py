"""Limits for the sync preflight's ``models.retrieve`` call (``classifier_access``).

The SDK default (600 s read timeout, 2 retries) could hold a sync at
"running" for about half an hour on a stalled call. The check is a single
small GET, so it gets a short budget; a timeout there is TRANSIENT and the
sync goes on.
"""
from __future__ import annotations

from typing import Final

MODEL_CHECK_TIMEOUT_SECONDS: Final = 10.0
MODEL_CHECK_MAX_RETRIES: Final = 1
