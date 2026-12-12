"""Which guild milestones a stored daily row proves."""
from __future__ import annotations

from app.core.wow_guild_milestones import MILESTONE_ALL_DUNGEONS


def reached_milestones(dungeons_done: int | None, clearable_dungeons: int) -> list[str]:
    """The milestone keys these stored numbers prove.

    ``dungeons_done``: the row's count of dungeons with a final-boss kill (None =
    Blizzard never sent it: proves nothing). ``clearable_dungeons``: every
    dungeon that can show as done.
    """
    if dungeons_done is not None and clearable_dungeons > 0 and dungeons_done >= clearable_dungeons:
        return [MILESTONE_ALL_DUNGEONS]
    return []
