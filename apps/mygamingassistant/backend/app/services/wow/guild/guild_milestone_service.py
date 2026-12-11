"""Claim guild milestones for a member whose stored numbers prove them.

Called by ``character_store_service`` inside the transaction that stores the
member's daily row, so a milestone is recorded only when what was stored
proves it (read back from the database, never from the fetch: a number
Blizzard didn't send keeps the day's earlier value). The first member to claim
a milestone in a guild keeps it for good; the claim is atomic
(``guild_milestone_repo.claim``).
"""
from __future__ import annotations

import logging
import uuid
from datetime import date

from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories.wow import character_metric_repo, guild_milestone_repo
from app.services.wow.character.character_dungeon_table import clearable_dungeon_count
from app.services.wow.guild.guild_milestone_rules import reached_milestones

logger = logging.getLogger(__name__)


async def record_reached(
    db: AsyncSession, *, guild_id: uuid.UUID, character_id: uuid.UUID, daily_metric_id: uuid.UUID, day: date,
) -> list[str]:
    """Claim, for the character's guild, every milestone its stored row ``daily_metric_id`` proves
    that the guild hasn't claimed yet; returns the keys this call won."""
    stored = await character_metric_repo.get(db, daily_metric_id)
    skills = await character_metric_repo.profession_skills(db, daily_metric_id)
    reached = reached_milestones(
        stored.dungeons_done, clearable_dungeon_count(), [(s.profession_id, s.skill, s.max_skill) for s in skills],
    )
    if not reached:
        return []
    claimed = await guild_milestone_repo.claimed_keys(db, guild_id)
    won: list[str] = []
    for key in reached:
        if key in claimed:
            continue
        if await guild_milestone_repo.claim(
            db, guild_id=guild_id, milestone_key=key, character_id=character_id, first_seen_day=day,
        ):
            won.append(key)
    if won:
        logger.info("Guild milestone claimed: %s by character %s", ", ".join(won), character_id)
    return won
