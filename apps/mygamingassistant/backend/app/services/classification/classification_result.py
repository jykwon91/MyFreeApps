"""ClassificationResult — structured output from the Claude lineup classifier.

Callers inspect success first; on failure they route on ``failure_kind``
(retry, count against the chapter, or stop), which ``classifier_api_failure`` sets from
the shared Anthropic error mapping (the error's class, HTTP status and ``error.type``).
``error_codes`` carries the failure's code(s) for logs and the operator, not for routing.

Per rules/check-third-party-error-codes.md: never return bare bool; always
surface error types so callers and Sentry dashboards can diagnose failures.
"""
from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from typing import Optional

from app.services.classification.classifier_call_failure_fields import ClassifierCallFailureFields

@dataclass
class ClassificationResult(ClassifierCallFailureFields):
    """Result of a single lineup classification call.

    On success:
      success=True, suggested_* fields populated, error_codes=[]

    On failure:
      success=False, suggested_* fields None, error_codes contains the
      failure's code(s): Anthropic's own ``error.type`` (e.g. 'rate_limit_error',
      'invalid_request_error'), ``http_<status>`` when the error body has no
      type, or ``connection_error`` for a transport failure.
    """

    success: bool

    # Strategy A grid fields (ingest-time multi-frame path only).
    # is_lineup: did the classifier judge the chapter to be a real tactical-FPS
    #   utility-lineup demo at all? None for the legacy single-image
    #   re-classify path (it cannot make this judgement — see classify_lineup).
    # best_stand_index / best_aim_index: 1-based index into the candidate frame
    #   grid the classifier was shown. None on the single-image path or when
    #   is_lineup is False. The orchestrator uploads these chosen frames.
    is_lineup: Optional[bool] = None
    best_stand_index: Optional[int] = None
    best_aim_index: Optional[int] = None

    # Suggested classification — may be None if classifier could not determine
    # the field confidently (slug failed to resolve → FK stays null).
    suggested_game_id: Optional[uuid.UUID] = None
    suggested_map_id: Optional[uuid.UUID] = None
    suggested_target_zone_id: Optional[uuid.UUID] = None
    suggested_stand_zone_id: Optional[uuid.UUID] = None
    suggested_side: Optional[str] = None
    suggested_utility_type_id: Optional[uuid.UUID] = None
    aim_anchor_x: Optional[float] = None
    aim_anchor_y: Optional[float] = None
    confidence: Optional[float] = None

    # Human-readable reasoning from the model; includes slug-resolution failures.
    reasoning: str = ""

    # Failure codes (empty list on success): on an Anthropic API failure,
    # ``error.type`` (``http_<status>`` when the body has none,
    # ``connection_error`` for a transport failure), set by
    # ``classifier_api_failure``. Routing uses ``failure_kind``, not these strings.
    error_codes: list[str] = field(default_factory=list)

    # Structured, machine-readable classification failures (per
    # rules/check-third-party-error-codes.md: a wrapper that knows WHY it
    # failed must not collapse to bare prose). Each entry is a stable code
    # token suitable for grouping/alerting, e.g.
    #   "unresolved_slug:target_zone:a-short:game=cs2"
    #   "cross_game_rejected:map=mirage:classified=valorant:actual=cs2"
    #   "invalid_confidence:high"
    # These are ALSO mirrored into error_codes so the existing
    # ClassifyResponse.error_codes path surfaces them to the operator/UI
    # without a schema change. reasoning still carries the human prose.
    classification_failures: list[str] = field(default_factory=list)

    # How many returned slugs (game/map/zones/utility) did not resolve against
    # the game-scoped reference data. Non-zero means a field was left null
    # because the model answered outside what it was offered.
    unresolved_slug_count: int = 0


@dataclass
class ThrowTimingResult(ClassifierCallFailureFields):
    """Result of the PR2 throw-localization Claude call.

    Deliberately a SEPARATE type from :class:`ClassificationResult` — the
    throw-timing pass is its own code path (own prompt, own schema, no slug
    resolution, no DB) per the frozen design contract. Conflating them would
    couple two prompts that evolve independently.

    On a successful API call ``success=True`` and ``is_lineup_throw`` reflects
    Claude's judgement (it may be ``False`` — a real "this chapter isn't a
    throw demo" answer, NOT an error). ``error_codes`` is populated only on an
    API/parse failure (per rules/check-third-party-error-codes.md — never a
    bare bool/None).

    ``release_index`` / ``result_index`` are 1-based into the dense frame
    window the call was shown. The parser guarantees
    ``result_index >= release_index`` when both are set (a result cannot
    precede its own release).

    ``causality_inverted_earlier_index`` is the diagnostic breadcrumb left
    when the model returned ``result_index < release_index`` (a result
    cannot precede its own release). The parser still forces
    ``result_index = release_index`` for the frozen contract, but records
    the ORIGINAL earlier index here so a caller can recognise the
    multi-demonstration signature (the model paired a LATE demo's release
    with an EARLY demo's result) and re-localise around the first event.
    ``None`` whenever no inversion occurred. See
    ``throw_localizer.localize_throw_with_refinement`` (causality recovery).

    ``earlier_demonstration_result_index`` is the GENERAL multi-demonstration
    signal (the inversion above is only the special case where the model
    happens to pair across demos). When the chapter demonstrates the SAME
    lineup more than once and the model localised release on a LATER repeat,
    it reports here the 1-based frame where an EARLIER demonstration's RESULT
    is first visible — strictly ``< release_index``. The localizer fires the
    SAME first-event recovery on it as on an inversion, re-centring on the
    first demonstration so the throw matches STAND / AIM (operator audit
    2026-05-30, lineup 69704f4a "Market Door": the throw-clip coarse pass
    confidently localised the 2nd demo at ~317 while STAND/AIM/LANDING sat on
    the 1st throw at ~298 — no inversion fired, so nothing pulled it back).
    ``None`` when there is one demonstration or release is already the earliest.
    """

    success: bool
    is_lineup_throw: Optional[bool] = None
    release_index: Optional[int] = None
    result_index: Optional[int] = None
    causality_inverted_earlier_index: Optional[int] = None
    earlier_demonstration_result_index: Optional[int] = None
    confidence: Optional[float] = None
    reasoning: str = ""
    error_codes: list[str] = field(default_factory=list)


@dataclass
class StandTimingResult(ClassifierCallFailureFields):
    """Result of the STAND-localization Claude call.

    Separate type from :class:`ThrowTimingResult` — STAND is a distinct code
    path (own prompt, own schema, different semantic target) that finds the
    frame the narrator DEMONSTRATES the throwing position, not the frame the
    throw is released. Conflating with ThrowTimingResult would couple two
    prompts that must evolve independently.

    On a successful API call ``success=True`` and
    ``has_stand_demonstration`` reflects Claude's judgement. A confident
    ``has_stand_demonstration=False`` (some chapters skip the stand-demo
    entirely) is a SUCCESSFUL answer, not an error — caller skips the STAND
    clip and shows the still. ``error_codes`` is populated only on an
    API/parse failure (per rules/check-third-party-error-codes.md — never a
    bare bool/None).

    ``stand_index`` is 1-based into the candidate frame window the call was
    shown. The caller maps it back to seconds via the same timestamp list.
    """

    success: bool
    has_stand_demonstration: Optional[bool] = None
    stand_index: Optional[int] = None
    confidence: Optional[float] = None
    reasoning: str = ""
    error_codes: list[str] = field(default_factory=list)


@dataclass
class AimTimingResult(ClassifierCallFailureFields):
    """Result of the AIM-localization Claude call.

    Separate type from :class:`StandTimingResult` and :class:`ThrowTimingResult`
    — AIM is a distinct code path (own prompt, own schema, different semantic
    target) that finds the frame the narrator DEMONSTRATES the LOCKED AIM
    (utility ready in hand, crosshair on landmark, before any windup motion),
    not the frame the throw is released and not the stand-location demo.
    Conflating with the other timing types would couple prompts that must
    evolve independently.

    Replaces the abandoned ``release_ts − _AIM_PRE_RELEASE_SECONDS``
    fixed-offset heuristic (operator pushback 2026-05-24: the AIM clip was
    showing the END of the throw animation because the constant could not
    accommodate variable windup lengths across utility types).

    On a successful API call ``success=True`` and ``has_aim_demonstration``
    reflects Claude's judgement. A confident ``has_aim_demonstration=False``
    (some chapters skip the aim-demo entirely) is a SUCCESSFUL answer, not
    an error — caller skips the AIM clip and shows the still. ``error_codes``
    is populated only on an API/parse failure
    (per rules/check-third-party-error-codes.md — never a bare bool/None).

    ``aim_index`` is 1-based into the candidate frame window the call was
    shown. The caller maps it back to seconds via the same timestamp list.
    """

    success: bool
    has_aim_demonstration: Optional[bool] = None
    aim_index: Optional[int] = None
    confidence: Optional[float] = None
    reasoning: str = ""
    error_codes: list[str] = field(default_factory=list)


@dataclass
class ThrowTechniqueResult(ClassifierCallFailureFields):
    """Result of the PR3 throw-technique Claude call.

    Deliberately a SEPARATE type from :class:`ThrowTimingResult` and
    :class:`ClassificationResult` — the technique pass is its own code path
    (own prompt, own schema, no slug resolution, no DB) per the frozen PR3
    design contract. It is decoupled from the clip pipeline: technique is
    extracted even when the clip is gated off (low timing confidence / no
    release frame), so conflating it with the timing call would lose technique
    for the lineups whose clip was skipped.

    On a successful API call ``success=True`` and ``technique`` may be
    ``None`` — a valid "cannot determine the technique from these frames"
    answer (not-a-throw / motion not visible / below the 0.55 confidence
    gate), NOT an error. ``error_codes`` is populated on an API/parse failure
    AND carries the structured gate codes (``technique_low_confidence:<c>`` /
    ``technique_no_confidence`` / ``invalid_confidence:<raw>``) on an
    otherwise-successful call, per rules/check-third-party-error-codes.md
    (never a bare bool/None).
    """

    success: bool
    technique: Optional[str] = None
    confidence: Optional[float] = None
    reasoning: str = ""
    error_codes: list[str] = field(default_factory=list)
