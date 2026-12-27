"""What every classifier result says about a failed Anthropic call, beyond its error codes."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

from app.services.classification.classifier_failure_kind import ClassifierFailureKind


@dataclass(kw_only=True)
class ClassifierCallFailureFields:
    # On a failed call (success=False): whether to retry the chapter, count it
    # against the chapter, or stop the sync. Set from the shared Anthropic error
    # mapping (``classifier_api_failure``), so callers route on this, never on
    # the error_codes strings. None on success and on paths that predate it
    # (treated as CHAPTER).
    failure_kind: Optional[ClassifierFailureKind] = None

    # HTTP status of the Anthropic error behind a failed call; None when the
    # failure was not an API error (unparseable answer, no frames), a transport
    # failure with no response, or on success. With ``error_codes[0]``
    # (Anthropic's error.type) it lets the sync spot the same rejection
    # repeating across chapters (``ClassifierRejectionStreak``).
    api_status: Optional[int] = None
