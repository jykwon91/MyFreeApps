"""The quests in the character's log (``GET /wow/characters/{slug}/quests/in-progress``)."""
from pydantic import BaseModel

from app.schemas.wow.character.character_quest import CharacterQuest


class CharacterQuestsInProgress(BaseModel):
    quests: list[CharacterQuest]
