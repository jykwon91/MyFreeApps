"""The text of a note, as the create and edit bodies accept it."""
from typing import Annotated

from pydantic import AfterValidator

from app.schemas.quick_list.control_characters import reject_control_characters_keeping_line_breaks

EntryText = Annotated[str, AfterValidator(reject_control_characters_keeping_line_breaks)]
