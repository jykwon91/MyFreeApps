"""What the fetch service needs to know about one job source."""
from __future__ import annotations

from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class SourceAdapter[FetchedT]:
    """One source's fetch call, and what its result says about postings it leaves out.

    ``returns_complete_listing`` is True when a successful fetch holds every
    open posting the saved search can have (a company's job board), so a stored
    posting that is absent has been taken down. It is False when the fetch is a
    slice of a larger result (one page of a ranked search): absence says
    nothing, and the posting ages out instead. No default, so a new source has
    to decide.
    """

    fetch: Callable[[dict[str, Any]], Awaitable[FetchedT]]
    returns_complete_listing: bool
