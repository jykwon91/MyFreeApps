"""A place on the owner's own list: somewhere to go back to, or to skip."""
from enum import StrEnum


class PlaceListState(StrEnum):
    GO_BACK = "go_back"
    SKIP = "skip"
