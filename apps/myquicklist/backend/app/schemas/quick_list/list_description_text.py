"""A list's description, as the create and edit bodies accept it: several lines are fine."""
from typing import Annotated

from pydantic import AfterValidator

from app.schemas.quick_list.control_characters import reject_control_characters_keeping_line_breaks

ListDescriptionText = Annotated[str, AfterValidator(reject_control_characters_keeping_line_breaks)]
