"""ResumeRefinementSession — live working document for the resume-refinement loop.

A session ties a user to a source resume upload and tracks the
markdown draft, the prioritized improvement targets, the pending AI
proposal, and per-session token / cost counters.

Status values: ``preparing`` (background critique + prefetch running),
``active`` (unlocked for user mutations), ``completed`` (user marked
done), ``abandoned`` (user explicitly walked away or auto-aged out),
``failed`` (background preparation failed; retryable).
"""
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.resume_refinement.turn import ResumeRefinementTurn


class ResumeRefinementSession(Base):
    __tablename__ = "resume_refinement_sessions"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    # Optional FK to the resume the user originally uploaded. Nullable so
    # the session survives the upload row being deleted; the session
    # still has its own ``current_draft`` to operate on.
    source_resume_job_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("resume_upload_jobs.id", ondelete="SET NULL"),
        nullable=True,
    )

    status: Mapped[str] = mapped_column(String(20), default="active", nullable=False)

    # Populated when background preparation fails — surfaced by the
    # frontend's "Try again" card. Cleared on retry / unlock.
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Worker claim marker for the ``preparing`` state: set under a
    # SKIP LOCKED row lock (``session_repo.lock_next_due_preparation`` then
    # ``mark_preparation_started``) so concurrent worker replicas never
    # prepare the same session twice. Cleared on transient failure so
    # a later poll retries.
    preparation_started_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True,
    )

    # Temporary preparation failures so far, and when the session may be
    # claimed again (NULL: now). Bounded by REFINEMENT_PREP_MAX_RETRIES.
    preparation_retry_count: Mapped[int] = mapped_column(
        Integer, default=0, server_default="0", nullable=False,
    )
    preparation_next_retry_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True,
    )

    # The live working markdown document. Updated whenever a user accepts
    # an AI proposal or supplies a custom rewrite for the current target.
    current_draft: Mapped[str] = mapped_column(Text, default="", nullable=False)

    # Output of the initial critique pass: ordered list of
    # {section, current_text, improvement_type, severity} dicts.
    improvement_targets: Mapped[list | None] = mapped_column(JSONB, nullable=True)

    # Pointer into ``improvement_targets`` — increments after each turn
    # the user accepts / overrides / skips.
    target_index: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    # Pending AI proposal state. Populated when ``advance_session`` emits
    # a proposal and cleared when the user accepts / overrides / skips.
    pending_target_section: Mapped[str | None] = mapped_column(Text, nullable=True)
    pending_proposal: Mapped[str | None] = mapped_column(Text, nullable=True)
    pending_rationale: Mapped[str | None] = mapped_column(Text, nullable=True)
    pending_clarifying_question: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Hallucination-guard state for the pending clarify. When the guard
    # downgrades a proposal, the flagged phrases and the held proposal
    # text are kept so (a) answering the clarify records the phrases as
    # confirmed facts, and (b) "Use it anyway" can apply the held text.
    pending_guard_flagged: Mapped[list | None] = mapped_column(JSONB, nullable=True)
    pending_flagged_proposal: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Session-level allowlist of facts the user explicitly confirmed
    # (clarify answers / "Use it anyway"). Passed into every guard check
    # so a confirmed fact is never re-flagged.
    confirmed_facts: Mapped[list] = mapped_column(
        JSONB, nullable=False, default=list, server_default="[]",
    )

    # Per-target count of guard flags, keyed by stringified target_index.
    # Drives the loop breaker: from the second flag on the same target,
    # the frontend offers the explicit "Use it anyway" confirmation.
    guard_flag_counts: Mapped[dict] = mapped_column(
        JSONB, nullable=False, default=dict, server_default="{}",
    )

    turn_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_tokens_in: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_tokens_out: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_cost_usd: Mapped[Decimal] = mapped_column(
        Numeric(10, 6), default=Decimal("0"), nullable=False,
    )

    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    # Per-target cache of generated AI proposals so navigating among
    # suggestions doesn't burn a fresh Claude round-trip on every
    # move. Keyed by stringified target_index. See
    # ``_generate_next_proposal`` (write path) and ``navigate`` (read
    # path) in session_service.py. ``request_alternative`` skips the
    # cache so the operator can force a regeneration.
    proposal_cache: Mapped[dict] = mapped_column(
        JSONB,
        nullable=False,
        default=dict,
        server_default="{}",
    )

    turns: Mapped[list["ResumeRefinementTurn"]] = relationship(  # type: ignore[name-defined]
        "ResumeRefinementTurn",
        back_populates="session",
        cascade="all, delete-orphan",
        order_by="ResumeRefinementTurn.turn_index",
    )

    @property
    def guard_can_force(self) -> bool:
        """True when the frontend should offer "Use it anyway".

        The loop breaker: once the guard has flagged the same target
        twice, re-asking the clarify question would loop forever, so the
        user gets an explicit accept-with-confirmation escape instead.
        """
        if not self.pending_flagged_proposal:
            return False
        counts = self.guard_flag_counts or {}
        return int(counts.get(str(self.target_index), 0)) >= 2

    @property
    def proposals_ready_count(self) -> int:
        """How many targets have a drafted proposal (or clarify) cached.

        Drives the honest "Drafting suggestions — k of N ready" copy in
        the preparing panel without exposing the raw cache payload.
        """
        return len(self.proposal_cache or {})

    __table_args__ = (
        CheckConstraint(
            "status IN ('preparing','active','completed','abandoned','failed')",
            name="chk_refinement_session_status",
        ),
        Index("ix_refinement_session_user", "user_id"),
        Index("ix_refinement_session_user_status", "user_id", "status"),
    )
