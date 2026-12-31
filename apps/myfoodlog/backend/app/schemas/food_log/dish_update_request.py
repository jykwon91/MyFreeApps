"""Body of ``PATCH /dishes/{id}``: only the fields sent change; a field sent as null is cleared."""
from pydantic import BaseModel, ConfigDict, Field

from app.core.food_log_constants import DISH_NAME_MAX_LENGTH
from app.core.reaction import Reaction
from app.schemas.food_log.line_text import LineText


class DishUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: LineText | None = Field(default=None, min_length=1, max_length=DISH_NAME_MAX_LENGTH)
    reaction: Reaction | None = None
    order_again: bool | None = None
