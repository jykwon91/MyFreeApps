"""Pydantic schemas for the resume-refinement feature."""
from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.resume_refinement.ai_refusal_read import AiRefusalRead
from app.schemas.resume_refinement.seen_suggestion import SeenSuggestion


class ImprovementTarget(BaseModel):
    """One entry in the prioritized critique list.

    Produced by the initial critique pass. The rewrite loop walks the
    list in order, generating one proposal per target.
    """

    section: str = Field(..., description="Section/bullet identifier — e.g. 'Senior SWE @ Acme — bullet 2'.")
    current_text: str = Field(..., description="Verbatim text from the source resume.")
    improvement_type: Literal[
        "add_metric",
        "add_outcome",
        "tighten_phrasing",
        "remove_jargon",
        "stronger_verb",
        "add_scope",
        "fix_grammar",
        "other",
    ] = Field(..., description="Why this section needs work.")
    severity: Literal["critical", "high", "medium", "low"] = Field(
        ..., description="Priority for the rewrite loop ordering.",
    )
    notes: str | None = Field(
        default=None,
        description="Critique pass's free-form notes about why this target matters.",
    )
    origin: Literal["ai", "user"] = Field(
        default="ai",
        description="'ai' for critique-chosen targets; 'user' when the user "
        "clicked a draft line to create the target themselves.",
    )


class TurnRead(BaseModel):
    id: uuid.UUID
    turn_index: int
    role: str
    target_section: str | None = None
    proposed_text: str | None = None
    user_text: str | None = None
    rationale: str | None = None
    clarifying_question: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class SessionRead(BaseModel):
    id: uuid.UUID
    source_resume_job_id: uuid.UUID | None = None
    status: str
    current_draft: str
    improvement_targets: list[ImprovementTarget] | None = None
    target_index: int
    pending_target_section: str | None = None
    pending_proposal: str | None = None
    pending_rationale: str | None = None
    pending_clarifying_question: str | None = None
    # Hallucination-guard state: phrases flagged on the pending clarify,
    # and whether the loop breaker should offer "Use it anyway" (the
    # same target has been guard-flagged twice or more).
    pending_guard_flagged: list[str] | None = None
    guard_can_force: bool = False
    turn_count: int
    total_tokens_in: int
    total_tokens_out: int
    total_cost_usd: Decimal
    # Background-preparation surface: error for the "Try again" card,
    # ready-count for the honest "Drafting suggestions k/N" copy.
    error_message: str | None = None
    proposals_ready_count: int = 0
    completed_at: datetime | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class SessionWithTurnsRead(SessionRead):
    turns: list[TurnRead] = Field(default_factory=list)
    # Set when the user's action was saved but the daily AI cap kept the next suggestion from being
    # generated; the action itself succeeded (HTTP 200).
    ai_refusal: AiRefusalRead | None = None


class SessionStartRequest(BaseModel):
    """Start a new refinement session from a previously-uploaded resume.

    The source job must be ``status='complete'`` so we have parsed
    fields to render into the initial markdown draft.
    """

    source_resume_job_id: uuid.UUID = Field(
        ...,
        description="ID of an existing ``resume_upload_jobs`` row, status=complete.",
    )


class TurnAcceptRequest(SeenSuggestion):
    """User accepts the pending AI proposal as-is (or the guard-held one)."""


class TurnCustomRequest(SeenSuggestion):
    """User supplies their own rewrite instead of the AI proposal."""

    user_text: str = Field(..., min_length=1, max_length=4000)


class TurnAlternativeRequest(SeenSuggestion):
    """User asks Claude for a different proposal for the same target.

    Optional ``hint`` lets the user nudge the regenerated proposal
    (e.g. "make it more concise", "emphasize technical leadership").
    """

    hint: str | None = Field(default=None, max_length=500)


class TurnSkipRequest(SeenSuggestion):
    """User skips the current target without modifying it."""


class SessionCompleteRequest(BaseModel):
    """User marks the session done. Locks the current_draft."""

    pass


class NavigateRequest(BaseModel):
    """Move the iteration cursor without acting on the current proposal."""

    direction: Literal["next", "prev"] = Field(
        ...,
        description="Move to the next or previous improvement target.",
    )


class TargetFromLineRequest(BaseModel):
    """User clicked a draft line to get a suggestion for it.

    ``current_text`` must be the raw markdown line content (minus any
    ``- `` bullet marker) so the rewrite's verbatim substring replace
    still matches the draft. ``section`` is the nearest preceding
    ``##`` heading — used for the target label and transcript grouping.
    """

    current_text: str = Field(..., min_length=1, max_length=2000)
    section: str = Field(default="", max_length=200)
