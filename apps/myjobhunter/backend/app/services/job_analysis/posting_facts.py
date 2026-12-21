"""The structured facts a job posting carries, as the fit scorer is shown them."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal


@dataclass(frozen=True, slots=True)
class PostingFacts:
    """Structured posting fields known before Claude reads the description.

    Every field is optional: a source that lacks one leaves it ``None`` and the
    prompt says "not provided" rather than omitting or inventing it.
    """

    title: str | None = None
    company: str | None = None
    location: str | None = None
    remote_type: str | None = None
    salary_min: Decimal | float | None = None
    salary_max: Decimal | float | None = None
    salary_currency: str | None = None
    salary_period: str | None = None
    posted_at: datetime | None = None
    # For sources that give only a last-modified time (Greenhouse), never a posted date.
    last_updated_at: datetime | None = None
    first_seen_at: datetime | None = None
    publisher: str | None = None
