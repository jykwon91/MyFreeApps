"""CategoryCorrection construction and the categorizer's view of one."""
from app.core.categorizer_example import CategorizerExample
from app.models.quick_list.category_correction import CategoryCorrection
from app.models.quick_list.entry import Entry
from app.models.quick_list.quick_list import QuickList
from app.schemas.quick_list.category_correction_export import CategoryCorrectionExport


def from_move(entry: Entry) -> CategoryCorrection:
    """The correction for ``entry`` after it was moved to its current list."""
    return CategoryCorrection(
        user_id=entry.user_id,
        entry_id=entry.id,
        list_id=entry.list_id,
        entry_text=entry.text,
    )


def to_example(correction: CategoryCorrection, chosen: QuickList) -> CategorizerExample:
    return CategorizerExample(text=correction.entry_text, list_id=chosen.id, list_name=chosen.name)


def to_export(correction: CategoryCorrection) -> CategoryCorrectionExport:
    return CategoryCorrectionExport.model_validate(correction, from_attributes=True)
