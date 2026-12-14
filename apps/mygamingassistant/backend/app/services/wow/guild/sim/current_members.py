"""The guild's members as their stored sheets are now, which decides which sim results still hold."""
from __future__ import annotations

import uuid
from typing import NamedTuple

from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories.wow import guild_repo
from app.schemas.wow.sim_export.sim_member import SimMember
from app.services.wow.character.character_sheet_codec import read_sheet
from app.services.wow.guild.guild_sim_export_mapper import sim_member_from_row
from app.services.wow.guild.sim.current_sim_member import CurrentSimMember


class CurrentMembers(NamedTuple):
    # Every live member the guild pages show: the ones with a readable sheet.
    visible: frozenset[str]
    # By slug, those who can be simulated.
    simulatable: dict[str, CurrentSimMember]


async def load(db: AsyncSession, guild_id: uuid.UUID) -> CurrentMembers:
    ids = await guild_repo.member_ids_by_slug(db, guild_id)
    visible: set[str] = set()
    simulatable: dict[str, CurrentSimMember] = {}
    for row in await guild_repo.member_sheets(db, guild_id):
        if read_sheet(row.sheet, row.sheet_version) is None:
            continue
        visible.add(row.slug)
        member = sim_member_from_row(row)
        if isinstance(member, SimMember) and row.slug in ids:
            simulatable[row.slug] = CurrentSimMember(ids[row.slug], member.sheet_hash)
    return CurrentMembers(frozenset(visible), simulatable)
