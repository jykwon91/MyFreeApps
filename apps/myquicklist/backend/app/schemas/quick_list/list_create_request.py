"""Body of ``POST /lists``."""
from pydantic import BaseModel, ConfigDict, Field

from app.core.list_kind import ListKind
from app.core.quick_list_constants import LIST_DESCRIPTION_MAX_LENGTH, LIST_NAME_MAX_LENGTH
from app.schemas.quick_list.list_description_text import ListDescriptionText
from app.schemas.quick_list.list_name_text import ListNameText


class ListCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: ListNameText = Field(min_length=1, max_length=LIST_NAME_MAX_LENGTH)
    kind: ListKind = ListKind.PLAIN
    # Goes into the categorizer prompt: say what belongs on the list.
    description: ListDescriptionText = Field(default="", max_length=LIST_DESCRIPTION_MAX_LENGTH)
    # Omitted: after every existing list.
    sort_order: int | None = Field(default=None, ge=0)
