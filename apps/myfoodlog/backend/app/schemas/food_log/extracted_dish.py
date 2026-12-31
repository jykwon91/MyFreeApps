"""One dish read out of a transcript: a suggestion the owner confirms, not a saved dish."""
from pydantic import BaseModel, Field

from app.core.food_log_constants import DISH_NAME_MAX_LENGTH
from app.core.reaction import Reaction


class ExtractedDish(BaseModel):
    name: str = Field(min_length=1, max_length=DISH_NAME_MAX_LENGTH)
    reaction: Reaction | None = None
    order_again: bool | None = None
