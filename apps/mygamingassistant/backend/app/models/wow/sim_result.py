"""WowSimResult — one crafted item or enchant tried on a member, against their baseline.

Every candidate is stored, not only the best: the reader ranks them, and the
runner skips the ones whose ``cache_key`` is already here.
"""
import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.wow_sim_results import SIM_CANDIDATE_KINDS, SIM_FOCUSES, SIM_SLOTS, SIM_VERDICTS
from app.db.base import Base

_SLOT_LIST = ", ".join(f"'{slot}'" for slot in SIM_SLOTS)
_KIND_LIST = ", ".join(f"'{kind}'" for kind in SIM_CANDIDATE_KINDS)
_VERDICT_LIST = ", ".join(f"'{verdict}'" for verdict in SIM_VERDICTS)
_FOCUS_LIST = ", ".join(f"'{focus}'" for focus in SIM_FOCUSES)


class WowSimResult(Base):
    __tablename__ = "wow_sim_result"
    __table_args__ = (
        # One result per change to a member and focus; also the read of a baseline's results.
        UniqueConstraint("baseline_id", "focus", "slot", "kind", "candidate_id", name="uq_wowsimresult_candidate"),
        CheckConstraint(f"focus IN ({_FOCUS_LIST})", name="ck_wowsimresult_focus"),
        CheckConstraint(f"slot IN ({_SLOT_LIST})", name="ck_wowsimresult_slot"),
        CheckConstraint(f"kind IN ({_KIND_LIST})", name="ck_wowsimresult_kind"),
        CheckConstraint(f"verdict IN ({_VERDICT_LIST})", name="ck_wowsimresult_verdict"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, server_default=func.gen_random_uuid(),
    )
    baseline_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("wow_sim_baseline.id", ondelete="CASCADE"), nullable=False,
    )
    # ``pve``: the role's usual fights. A school: that school's resistance fight.
    focus: Mapped[str] = mapped_column(String(8), nullable=False, default="pve", server_default="pve")
    slot: Mapped[str] = mapped_column(String(10), nullable=False)
    kind: Mapped[str] = mapped_column(String(8), nullable=False)
    # The item id or the enchanting recipe's spell id, by ``kind``.
    candidate_id: Mapped[int] = mapped_column(Integer, nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    # Slugs of the members who know the recipe.
    crafters: Mapped[list[str]] = mapped_column(JSONB, nullable=False)
    # The profession skill needed to wear it, when the member's skills aren't known.
    needs: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    verdict: Mapped[str] = mapped_column(String(12), nullable=False)
    iterations: Mapped[int] = mapped_column(Integer, nullable=False)
    # What the member is judged on, each with its delta and 95% bounds (``SimMetric``).
    metrics: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False)
    # Effects the engine leaves out of the new and old item, and assumptions (``SimNotCounted``).
    not_counted: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    # In a resistance fight: the member's resistance to its school with the change made.
    resistance: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    cache_key: Mapped[str] = mapped_column(String(64), nullable=False)
    computed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False,
        default=lambda: datetime.now(timezone.utc), server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False,
        default=lambda: datetime.now(timezone.utc), server_default=func.now(),
        onupdate=lambda: datetime.now(timezone.utc),
    )
