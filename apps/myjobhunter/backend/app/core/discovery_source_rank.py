"""Which discovery source a posting seen through two of them should be kept under."""
from __future__ import annotations

# The company's own applicant-tracking board: the posting's canonical page and
# apply link, and a feed that is the complete listing (so absence means closed).
COMPANY_BOARD_SOURCES = frozenset({"greenhouse", "lever", "ashby"})


def outranks(source: str, other: str) -> bool:
    """Whether a posting from ``source`` should replace ``other``'s copy of it."""
    return source in COMPANY_BOARD_SOURCES and other not in COMPANY_BOARD_SOURCES
