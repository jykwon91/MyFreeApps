"""The set an equipped item belongs to."""
from pydantic import BaseModel

from app.schemas.wow.character.character_set_bonus import CharacterSetBonus


class CharacterItemSet(BaseModel):
    name: str
    # Every item id in the set.
    pieces: list[int]
    bonuses: list[CharacterSetBonus]
