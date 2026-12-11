"""WowGuildMilestone repository — which milestones a guild has claimed, and who holds them.

Standalone functions like the other MGA repositories. The caller owns the
transaction; these only flush.
"""
from __future__ import annotations

import uuid
from datetime import date

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.wow.character import WowCharacter
from app.models.wow.guild_milestone import WowGuildMilestone
from app.repositories.wow.guild_milestone_row import GuildMilestoneRow


async def claimed_keys(db: AsyncSession, guild_id: uuid.UUID) -> set[str]:
    """The milestones the guild has already claimed."""
    result = await db.execute(select(WowGuildMilestone.milestone_key).where(WowGuildMilestone.guild_id == guild_id))
    return set(result.scalars())


async def claim(
    db: AsyncSession, *, guild_id: uuid.UUID, milestone_key: str, character_id: uuid.UUID, first_seen_day: date,
) -> bool:
    """Record the character as the milestone's holder unless the guild already has one.

    One atomic INSERT … ON CONFLICT DO NOTHING on the (guild, milestone)
    constraint: of two members claiming at once, the first to commit wins and the
    other's insert does nothing. True only when this call won.
    """
    table = WowGuildMilestone.__table__
    stmt = (
        pg_insert(table)
        .values(guild_id=guild_id, milestone_key=milestone_key, character_id=character_id, first_seen_day=first_seen_day)
        .on_conflict_do_nothing(constraint="uq_wowguildmilestone_guild_key")
        .returning(table.c.id)
    )
    return (await db.execute(stmt)).scalar_one_or_none() is not None


async def for_guild(db: AsyncSession, guild_id: uuid.UUID) -> list[GuildMilestoneRow]:
    """The guild's claimed milestones with their holders, earliest first."""
    m = WowGuildMilestone
    result = await db.execute(
        select(m.milestone_key, WowCharacter.slug, m.first_seen_day)
        .join(WowCharacter, WowCharacter.id == m.character_id)
        .where(m.guild_id == guild_id)
        .order_by(m.first_seen_day, m.created_at, m.milestone_key)
    )
    return [GuildMilestoneRow(*row) for row in result.all()]
