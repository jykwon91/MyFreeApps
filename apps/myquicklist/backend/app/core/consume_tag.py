"""What kind of thing an entry on a watch-and-listen list is."""
from enum import StrEnum


class ConsumeTag(StrEnum):
    MOVIE = "movie"
    SHOW = "show"
    PODCAST = "podcast"
    OTHER = "other"
