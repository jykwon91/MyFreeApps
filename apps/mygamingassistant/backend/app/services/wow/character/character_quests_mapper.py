"""Blizzard's ``/quests/completed`` and ``/quests`` → the character's quest schemas."""
from __future__ import annotations

from typing import Any

from app.schemas.wow.character.character_completed_quests import CharacterCompletedQuests
from app.schemas.wow.character.character_quest import CharacterQuest
from app.schemas.wow.character.character_quests_in_progress import CharacterQuestsInProgress
from app.services.wow.character.character_json import as_int, as_str


def to_completed_quests(raw: dict[str, Any] | None) -> CharacterCompletedQuests:
    """Each turned-in quest's id, sorted and once; rows without an id are dropped. None (404) = none yet."""
    rows = (raw or {}).get("quests")
    ids = {as_int(row.get("id")) for row in rows if isinstance(row, dict)} if isinstance(rows, list) else set()
    return CharacterCompletedQuests(quest_ids=sorted(i for i in ids if i is not None))


def to_quests_in_progress(raw: dict[str, Any] | None) -> CharacterQuestsInProgress:
    """The quest log, in Blizzard's order; rows without an id and name are dropped. None (404) = an empty log."""
    rows = (raw or {}).get("in_progress")
    quests = []
    for row in rows if isinstance(rows, list) else []:
        if not isinstance(row, dict):
            continue
        quest_id, name = as_int(row.get("id")), as_str(row.get("name"))
        if quest_id is not None and name:
            quests.append(CharacterQuest(id=quest_id, name=name))
    return CharacterQuestsInProgress(quests=quests)
