"""One quest in the character's log."""
from pydantic import BaseModel


class CharacterQuest(BaseModel):
    id: int
    name: str
