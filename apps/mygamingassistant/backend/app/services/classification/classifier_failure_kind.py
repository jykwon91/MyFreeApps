"""Why a classifier call failed, as far as what to do next is concerned."""
from __future__ import annotations

from enum import Enum


class ClassifierFailureKind(Enum):
    # Anthropic is briefly unable (429, 5xx / 529 overloaded, connection, timeout):
    # try the chapter again later, however often.
    TRANSIENT = "transient"
    # This chapter's request or answer is bad (400, 413, 422, unparseable JSON,
    # no frames): retrying may not help, so the attempts are counted.
    CHAPTER = "chapter"
    # The classifier can't work for any chapter (no key, 401, 402 billing, 403,
    # 404 model, unusable source scope): stop the sync and say so.
    CONFIG = "config"
