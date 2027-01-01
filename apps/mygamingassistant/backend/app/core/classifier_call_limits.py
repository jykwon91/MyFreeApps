"""Limits for one classifier ``messages.create`` call made during ingestion.

The SDK default (600 s timeout, 2 retries) lets one call run for about 30
minutes, longer than ``CLAIM_LEASE``: the chapter's claim would be taken over
by another sync while this one still waits on the answer. A classifier call
here is one image-heavy request with at most 700 output tokens and answers in
seconds, so two minutes is generous. One retry covers a dropped connection or
a 429/529. The worst case is (retries + 1) x timeout plus the SDK's backoff
(at most 8 s per retry), under 4.5 minutes: less than half of ``CLAIM_LEASE``,
which leaves the rest for frame extraction, the uploads and the insert.
"""
from __future__ import annotations

from typing import Final

CLASSIFIER_CALL_TIMEOUT_SECONDS: Final = 120.0
CLASSIFIER_CALL_MAX_RETRIES: Final = 1
