"""The guild's sim results: each member's best and second best change per slot.

Shows what the guild help data shows: live members of the guild with a readable
sheet. Results simulated on gear a member no longer wears are left out.
"""
from __future__ import annotations

import uuid

from app.db.session import unit_of_work
from app.models.wow.sim_result import WowSimResult
from app.repositories.wow import guild_repo, sim_baseline_repo, sim_result_repo
from app.schemas.wow.sim_results.guild_sim_member import GuildSimMember
from app.schemas.wow.sim_results.guild_sim_response import GuildSimResponse
from app.services.wow.guild.sim import current_members
from app.services.wow.guild.sim.sim_result_mapper import member_response


async def get_results(slug: str) -> GuildSimResponse | None:
    """None when the guild isn't stored. A gone guild has no results."""
    async with unit_of_work() as db:
        guild = await guild_repo.get_by_slug(db, slug)
        if guild is None:
            return None
        if guild.gone_at is not None:
            return GuildSimResponse(members=[])
        current = await current_members.load(db, guild.id)
        baselines = {b.character_id: b for b in await sim_baseline_repo.for_guild(db, guild.id)}
        rows = await sim_result_repo.for_baselines(db, [b.id for b in baselines.values()])

    by_baseline: dict[uuid.UUID, list[WowSimResult]] = {}
    for row in rows:
        by_baseline.setdefault(row.baseline_id, []).append(row)
    members: list[GuildSimMember] = []
    for member_slug, member in sorted(current.simulatable.items()):
        baseline = baselines.get(member.character_id)
        if baseline is None or baseline.sheet_hash != member.sheet_hash:
            continue
        members.append(member_response(member_slug, baseline, by_baseline.get(baseline.id, []), current.visible))
    return GuildSimResponse(members=members)
