"""Work a probed request reached, other than a limiter charge."""
from __future__ import annotations

from enum import StrEnum


class ProbeMilestone(StrEnum):
    DATABASE_ACCESS = "database access"
    ENDPOINT = "endpoint"
