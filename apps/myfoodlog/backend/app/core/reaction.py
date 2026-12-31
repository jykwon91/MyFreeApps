"""How a visit or a dish went."""
from enum import StrEnum


class Reaction(StrEnum):
    LOVED = "loved"
    FINE = "fine"
    SKIP = "skip"
