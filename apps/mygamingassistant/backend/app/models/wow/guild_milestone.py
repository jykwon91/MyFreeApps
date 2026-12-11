"""WowGuildMilestone — who was first in a guild to reach a milestone (every dungeon cleared, a profession maxed).

Written by ``guild_milestone_service`` in the same transaction that stores the
daily numbers proving it, never inferred from missing data. One row per
(guild, milestone): the unique constraint is the arbiter, so the first insert
wins and two members reaching it at once can't both. ``first_seen_day`` is the
UTC day we first SAW the member meet it (we only see members on the days they
are looked up or refreshed), not when they did it. Rows are permanent: a
holder who leaves the guild keeps the record (the page then skips it).
"""
import uuid
from datetime import date, datetime, timezone

from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, Index, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.wow_guild_milestones import GUILD_MILESTONE_KEY_MAX_LENGTH, GUILD_MILESTONE_KEYS
from app.db.base import Base

_KEY_LIST = ", ".join(f"'{key}'" for key in GUILD_MILESTONE_KEYS)


class WowGuildMilestone(Base):
    __tablename__ = "wow_guild_milestone"
    __table_args__ = (
        # One holder per milestone per guild; also the guild's read.
        UniqueConstraint("guild_id", "milestone_key", name="uq_wowguildmilestone_guild_key"),
        CheckConstraint(f"milestone_key IN ({_KEY_LIST})", name="ck_wowguildmilestone_key"),
        Index("ix_wowguildmilestone_character_id", "character_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=func.gen_random_uuid(),
    )
    guild_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("wow_guild.id", ondelete="CASCADE"), nullable=False,
    )
    milestone_key: Mapped[str] = mapped_column(String(GUILD_MILESTONE_KEY_MAX_LENGTH), nullable=False)
    character_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("wow_character.id", ondelete="CASCADE"), nullable=False,
    )
    # The UTC day we first saw the character meet it.
    first_seen_day: Mapped[date] = mapped_column(Date, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
    )
