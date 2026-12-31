"""A single line of text (a name, an address): no control character at all."""
from typing import Annotated

from pydantic import AfterValidator

from app.schemas.food_log.control_characters import reject_every_control_character

LineText = Annotated[str, AfterValidator(reject_every_control_character)]
