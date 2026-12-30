"""Body of ``PATCH /lists/{id}``: only the fields sent change."""
from pydantic import BaseModel, ConfigDict, Field

from app.core.list_kind import ListKind
from app.core.quick_list_constants import LIST_DESCRIPTION_MAX_LENGTH, LIST_NAME_MAX_LENGTH
from app.schemas.quick_list.list_description_text import ListDescriptionText
from app.schemas.quick_list.list_name_text import ListNameText


class ListUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: ListNameText | None = Field(default=None, min_length=1, max_length=LIST_NAME_MAX_LENGTH)
    kind: ListKind | None = None
    description: ListDescriptionText | None = Field(default=None, max_length=LIST_DESCRIPTION_MAX_LENGTH)
    sort_order: int | None = Field(default=None, ge=0)
