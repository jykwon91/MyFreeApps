"""One bonus of an item set, as the character's equipped piece lists it."""
from pydantic import BaseModel


class CharacterSetBonus(BaseModel):
    # Pieces worn needed for it.
    needs: int
    text: str
    active: bool
