"""Which guild milestones a stored daily row proves."""
from __future__ import annotations

from collections.abc import Iterable

from app.core.wow_guild_milestones import (
    MILESTONE_ALL_DUNGEONS,
    MILESTONE_PROFESSION_IDS,
    PROFESSION_SKILL_CAP,
)


def reached_milestones(
    dungeons_done: int | None, clearable_dungeons: int, skills: Iterable[tuple[int, int, int]],
) -> list[str]:
    """The milestone keys these stored numbers prove.

    ``dungeons_done``: the row's count of dungeons with a final-boss kill (None =
    Blizzard never sent it: proves nothing). ``clearable_dungeons``: every
    dungeon that can show as done. ``skills``: the row's ``(profession_id, skill,
    max_skill)`` triples. A profession is maxed at the cap with a rank cap of the
    cap too.
    """
    reached: list[str] = []
    if dungeons_done is not None and clearable_dungeons > 0 and dungeons_done >= clearable_dungeons:
        reached.append(MILESTONE_ALL_DUNGEONS)
    maxed = {profession_id for profession_id, skill, max_skill in skills
             if skill >= PROFESSION_SKILL_CAP and max_skill >= PROFESSION_SKILL_CAP}
    reached.extend(key for key, profession_id in MILESTONE_PROFESSION_IDS.items() if profession_id in maxed)
    return reached
