"""The outcome of a landing-clip generation attempt."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional


@dataclass
class LandingClipGenerationResult:
    """Structured outcome of a landing-clip-generation attempt.

    Mirrors :class:`ClipGenerationResult` so the orchestrator's
    summary logging and the backfill stats can route on ``status`` uniformly.

    ``status`` is one of:
      - ``"generated"`` — clip cut, uploaded, ``landing_clip_url`` committed.
        ``clip_key`` is set.
      - ``"skipped"``   — deliberately no clip (not a throw / low confidence /
        no result frame / chapter too short / classifier disabled / no
        precomputed result_ts when called from ingest). NOT an error; the
        LandingPane gracefully falls back to "Lands in: <zone>" text.
      - ``"failed"``    — an operational failure (download / extract / cut /
        upload / Claude API). ``error_codes`` carries the structured reason;
        ``landing_clip_url`` is left NULL; the lineup still works from its
        stills + (possibly) throw clip + zone text. A later backfill run can
        retry.
    """

    status: str
    clip_key: Optional[str] = None
    skip_reason: Optional[str] = None
    error_codes: list[str] = field(default_factory=list)
    reasoning: str = ""
    confidence: Optional[float] = None
    is_lineup_throw: Optional[bool] = None
    result_ts: Optional[float] = None
    clip_start: Optional[float] = None
    clip_duration: Optional[float] = None
