"""A list's name, as the create and edit bodies accept it: one line, so no control character at all."""
from typing import Annotated

from pydantic import AfterValidator

from app.schemas.quick_list.control_characters import reject_every_control_character

ListNameText = Annotated[str, AfterValidator(reject_every_control_character)]
