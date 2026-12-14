"""One member's stored sheet to their sim inputs."""
from __future__ import annotations

import hashlib
import json

from app.core.wow_sim_export import SIM_LEVEL, SIM_REASON_NO_SHEET, SIM_REASON_SHEET_UNREADABLE
from app.repositories.wow.guild_help_row import GuildHelpRow
from app.schemas.wow.character.character_item import CharacterItem
from app.schemas.wow.character.character_response import CharacterResponse
from app.schemas.wow.character.character_talent_pick import CharacterTalentPick
from app.schemas.wow.guild.guild_member_talent_tree_response import GuildMemberTalentTreeResponse
from app.schemas.wow.sim_export.sim_item import SimItem
from app.schemas.wow.sim_export.sim_member import SimMember
from app.schemas.wow.sim_export.sim_unavailable_member import SimUnavailableMember
from app.services.wow.character.character_sheet_codec import read_sheet


def _active_picks(sheet: CharacterResponse) -> list[CharacterTalentPick] | None:
    if sheet.talents is None:
        return None
    picks = next((group.picks for group in sheet.talents.groups if group.active), [])
    return sorted(picks, key=lambda pick: pick.id)


def _sim_item(item: CharacterItem) -> SimItem:
    return SimItem(
        slot=item.slot,
        item_id=item.item_id,
        name=item.name,
        inventory_type=item.inventory_type,
        enchantments=item.enchantments,
        permanently_enchanted=item.permanently_enchanted,
        armor=item.armor,
        stats=[stat.text for stat in item.stats],
    )


def _sheet_hash(member: SimMember) -> str:
    inputs = member.model_dump(mode="json", include={"class_id", "race", "level", "talents", "items"})
    canonical = json.dumps(inputs, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode()).hexdigest()


def sim_member_from_row(row: GuildHelpRow) -> SimMember | SimUnavailableMember | None:
    """The member's sim inputs, why they can't be read, or None for a member below the level cap."""
    if row.sheet is None:
        return SimUnavailableMember(slug=row.slug, reason=SIM_REASON_NO_SHEET)
    sheet = read_sheet(row.sheet, row.sheet_version)
    if sheet is None:
        return SimUnavailableMember(slug=row.slug, reason=SIM_REASON_SHEET_UNREADABLE)
    if sheet.level != SIM_LEVEL:
        return None
    spec = None
    if row.talent_points is not None:
        spec = [GuildMemberTalentTreeResponse(**tree) for tree in row.talent_points]
    member = SimMember(
        slug=row.slug,
        class_id=row.class_id,
        race=sheet.race,
        level=sheet.level,
        spec=spec,
        talents=_active_picks(sheet),
        items=[_sim_item(item) for item in sheet.items],
        sheet_hash="",
    )
    member.sheet_hash = _sheet_hash(member)
    return member
