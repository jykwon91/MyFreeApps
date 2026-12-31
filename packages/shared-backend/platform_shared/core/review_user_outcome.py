"""What ``create-review-user`` found or did."""
from enum import StrEnum


class ReviewUserOutcome(StrEnum):
    CREATED = "created"
    EXISTS = "exists"
    EXISTS_DISABLED = "exists_disabled"
