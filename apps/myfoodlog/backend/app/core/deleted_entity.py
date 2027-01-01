"""The kinds of record a ``deleted_record`` row can stand for: the ones a phone creates offline."""
from enum import StrEnum


class DeletedEntity(StrEnum):
    PLACE = "place"
    VISIT = "visit"
    DISH = "dish"
    MEDIA = "media"
