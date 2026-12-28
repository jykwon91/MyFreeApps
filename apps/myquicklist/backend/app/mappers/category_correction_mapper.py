"""CategoryCorrection construction and the categorizer's view of one."""
import uuid
from typing import Any

from app.core.categorizer_example import CategorizerExample
from app.models.quick_list.category_correction import CategoryCorrection
from app.models.quick_list.entry import Entry
from app.models.quick_list.quick_list import QuickList
from app.schemas.quick_list.category_correction_export import CategoryCorrectionExport


def move_values(entry: Entry) -> dict[str, Any]:
    """The correction row for ``entry`` after the owner put it on its current list."""
    return {
        "id": uuid.uuid4(),
        "user_id": entry.user_id,
        "entry_id": entry.id,
        "list_id": entry.list_id,
        "entry_text": entry.text,
    }


def to_example(correction: CategoryCorrection, chosen: QuickList) -> CategorizerExample:
    return CategorizerExample(text=correction.entry_text, list_id=chosen.id, list_name=chosen.name)


def to_export(correction: CategoryCorrection) -> CategoryCorrectionExport:
    return CategoryCorrectionExport.model_validate(correction, from_attributes=True)
