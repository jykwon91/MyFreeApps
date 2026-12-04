"""The outcome of a clip-generation attempt."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional


@dataclass
class ClipGenerationResult:
    """Structured outcome of a clip-generation attempt.

    ``status`` is one of:
      - ``"generated"`` — clip cut, uploaded, ``clip_url`` committed.
        ``clip_key`` is set.
      - ``"skipped"``   — deliberately no clip (not a throw / low confidence /
        no release frame / chapter too short / classifier disabled). NOT an
        error; the lineup is fully usable from its stills.
      - ``"failed"``    — an operational failure (download / extract / cut /
        upload / Claude API). ``error_codes`` carries the structured reason;
        ``clip_url`` is left NULL; the lineup still works from its stills. A
        later backfill run can retry.

    Never a bare bool/None — the caller and the backfill summary route on this
    (per rules/check-third-party-error-codes.md).
    """

    status: str
    clip_key: Optional[str] = None
    skip_reason: Optional[str] = None
    error_codes: list[str] = field(default_factory=list)
    reasoning: str = ""
    confidence: Optional[float] = None
    is_lineup_throw: Optional[bool] = None
    release_ts: Optional[float] = None
    result_ts: Optional[float] = None
    clip_start: Optional[float] = None
    clip_duration: Optional[float] = None
