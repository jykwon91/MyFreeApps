"""The guild page: a stored guild and its members, read from the database only.

A guild is stored when someone looks up one of its members on "Your
character"; the roster refresh (``guild_roster_service``) then fills in the
rest. Nothing here calls Blizzard.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from app.core.wow_guild import GUILD_GAINS_WINDOW_DAYS
from app.db.session import unit_of_work
from app.repositories.wow import guild_milestone_repo, guild_repo
from app.schemas.wow.guild.guild_response import GuildResponse
from app.services.wow.guild.guild_response_mapper import to_guild_response
from app.services.wow.guild.guild_roster_entry_json import entries_from_json
from app.services.wow.guild.guild_unlisted import unlisted_entries


async def get_guild(slug: str, *, today: date | None = None) -> GuildResponse | None:
    """The guild with this slug (live, else the latest gone one), or None if never stored.

    ``today`` (UTC, default now) sets the gains window.
    """
    day = today or datetime.now(timezone.utc).date()
    async with unit_of_work() as db:
        guild = await guild_repo.get_by_slug(db, slug)
        if guild is None:
            return None
        # A gone guild's members are guildless already; there is nobody to read.
        if guild.gone_at is not None:
            rows, skills, milestones, unlisted = [], [], [], None
        else:
            rows = await guild_repo.members(db, guild.id, gains_since=day - timedelta(days=GUILD_GAINS_WINDOW_DAYS))
            skills = await guild_repo.member_skills(db, guild.id)
            milestones = await guild_milestone_repo.for_guild(db, guild.id)
            entries = entries_from_json(guild.roster_entries, guild.roster_fetched_at)
            unlisted = None
            if entries is not None:
                # From the very rows the page lists, so the two can't disagree.
                member_ids = {r.blizzard_character_id for r in rows}
                entry_ids = [e.blizzard_character_id for e in entries if e.blizzard_character_id is not None]
                # Only a profile newer than the roster can say someone left; otherwise the roster wins.
                left_ids = set()
                if guild.roster_fetched_at is not None:
                    newer = await guild_repo.live_character_ids_checked_after(db, entry_ids, guild.roster_fetched_at)
                    left_ids = newer - member_ids
                unlisted = unlisted_entries(entries, member_ids, left_ids)
    return to_guild_response(guild, rows, skills, milestones, unlisted)
