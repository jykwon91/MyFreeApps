"""Body of ``POST /dishes``: a dish the owner added by hand."""
import uuid

from pydantic import BaseModel, ConfigDict, Field

from app.core.food_log_constants import DISH_NAME_MAX_LENGTH
from app.core.reaction import Reaction
from app.schemas.food_log.line_text import LineText


class DishCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    client_id: uuid.UUID
    visit_id: uuid.UUID
    name: LineText = Field(min_length=1, max_length=DISH_NAME_MAX_LENGTH)
    reaction: Reaction | None = None
    order_again: bool | None = None
