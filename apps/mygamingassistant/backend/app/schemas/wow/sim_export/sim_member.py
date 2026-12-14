"""One level-60 guild member's sim inputs, from their stored sheet."""
from pydantic import BaseModel

from app.schemas.wow.character.character_talent_pick import CharacterTalentPick
from app.schemas.wow.guild.guild_member_talent_tree_response import GuildMemberTalentTreeResponse
from app.schemas.wow.sim_export.sim_item import SimItem


class SimMember(BaseModel):
    slug: str
    class_id: int
    race: str
    level: int
    # Points per talent tree in the active set; None when not known.
    spec: list[GuildMemberTalentTreeResponse] | None
    # The active set's talents; None when not known, empty when no points are spent.
    talents: list[CharacterTalentPick] | None
    items: list[SimItem]
    # Changes exactly when a sim input does.
    sheet_hash: str
