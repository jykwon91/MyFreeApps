"""WowSimBaseline — one guild member as they are, the figure every sim result is compared to.

Posted by the sim runner. ``sheet_hash`` is the hash of the sim inputs the run
used; a row whose hash is no longer the member's is never served and is dropped
by the next post. Derived data, so no user FK: it can all be simulated again.
"""
import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.wow_sim_results import SIM_MODES
from app.db.base import Base

_MODE_LIST = ", ".join(f"'{mode}'" for mode in SIM_MODES)


class WowSimBaseline(Base):
    __tablename__ = "wow_sim_baseline"
    __table_args__ = (
        UniqueConstraint("character_id", name="uq_wowsimbaseline_character"),
        CheckConstraint(f"mode IN ({_MODE_LIST})", name="ck_wowsimbaseline_mode"),
        Index("ix_wowsimbaseline_guild_id", "guild_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, server_default=func.gen_random_uuid(),
    )
    guild_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("wow_guild.id", ondelete="CASCADE"), nullable=False,
    )
    character_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("wow_character.id", ondelete="CASCADE"), nullable=False,
    )
    sheet_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    mode: Mapped[str] = mapped_column(String(8), nullable=False)
    preset_id: Mapped[str] = mapped_column(String(40), nullable=False)
    # The member's own numbers, one entry per fight (``SimFightMetrics``).
    metrics: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False)
    # Effects and abilities left out of every number (``SimBaselineNotCounted``).
    not_counted: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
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
