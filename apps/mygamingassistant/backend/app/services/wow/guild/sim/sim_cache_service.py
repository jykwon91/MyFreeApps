"""The cache keys already stored, so the runner doesn't simulate them again."""
from __future__ import annotations

from app.db.session import unit_of_work
from app.repositories.wow import guild_repo, sim_baseline_repo, sim_result_repo
from app.schemas.wow.sim_results.sim_cache_member import SimCacheMember
from app.schemas.wow.sim_results.sim_cache_response import SimCacheResponse
from app.services.wow.guild.sim import current_members


async def get_cache(slug: str) -> SimCacheResponse | None:
    """None when the guild isn't stored. Only rows for the sheet each member wears now."""
    async with unit_of_work() as db:
        guild = await guild_repo.get_by_slug(db, slug)
        if guild is None:
            return None
        if guild.gone_at is not None:
            return SimCacheResponse(members=[])
        current = await current_members.load(db, guild.id)
        baselines = {b.character_id: b for b in await sim_baseline_repo.for_guild(db, guild.id)}
        results = await sim_result_repo.for_baselines(db, [b.id for b in baselines.values()])

    keys: dict[str, list[str]] = {}
    for row in results:
        keys.setdefault(str(row.baseline_id), []).append(row.cache_key)
    members: list[SimCacheMember] = []
    for member_slug, member in sorted(current.simulatable.items()):
        baseline = baselines.get(member.character_id)
        if baseline is None or baseline.sheet_hash != member.sheet_hash:
            continue
        members.append(SimCacheMember(
            slug=member_slug, baseline_key=baseline.cache_key, result_keys=sorted(keys.get(str(baseline.id), [])),
        ))
    return SimCacheResponse(members=members)
