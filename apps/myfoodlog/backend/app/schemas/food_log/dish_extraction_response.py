"""What the extractor read out of a spoken review. Nothing in it is stored."""
from pydantic import BaseModel, Field

from app.core.extraction_constants import EXTRACTED_MAX_DISHES, EXTRACTED_NOTES_MAX_LENGTH
from app.core.reaction import Reaction
from app.schemas.food_log.extracted_dish import ExtractedDish


class DishExtractionResponse(BaseModel):
    dishes: list[ExtractedDish] = Field(max_length=EXTRACTED_MAX_DISHES)
    would_return: Reaction | None = None
    notes: str | None = Field(default=None, max_length=EXTRACTED_NOTES_MAX_LENGTH)
