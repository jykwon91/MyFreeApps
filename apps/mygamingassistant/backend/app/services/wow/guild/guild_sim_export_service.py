"""Sim export: every live level-60 member's sim inputs, from the stored sheets."""
from __future__ import annotations

from app.db.session import unit_of_work
from app.repositories.wow import guild_repo
from app.schemas.wow.sim_export.sim_export_response import SimExportResponse
from app.schemas.wow.sim_export.sim_member import SimMember
from app.schemas.wow.sim_export.sim_unavailable_member import SimUnavailableMember
from app.services.wow.guild.guild_sim_export_mapper import sim_member_from_row


async def get_sim_export(slug: str) -> SimExportResponse | None:
    """None when the guild isn't stored. A gone guild exports nobody."""
    async with unit_of_work() as db:
        guild = await guild_repo.get_by_slug(db, slug)
        if guild is None:
            return None
        if guild.gone_at is not None:
            return SimExportResponse(guild_slug=slug, members=[], unavailable=[])
        rows = await guild_repo.member_sheets(db, guild.id)

    results = [sim_member_from_row(row) for row in rows]
    return SimExportResponse(
        guild_slug=slug,
        members=[r for r in results if isinstance(r, SimMember)],
        unavailable=[r for r in results if isinstance(r, SimUnavailableMember)],
    )
