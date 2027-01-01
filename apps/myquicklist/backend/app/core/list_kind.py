"""How a list's entries behave: plain notes, a checklist, or things to watch and listen to."""
from enum import StrEnum


class ListKind(StrEnum):
    PLAIN = "plain"
    CHECKLIST = "checklist"
    CONSUME = "consume"
