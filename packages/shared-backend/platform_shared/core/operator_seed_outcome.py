"""What the single-user operator seed found or did."""
from enum import StrEnum


class OperatorSeedOutcome(StrEnum):
    CREATED = "created"
    ADOPTED_EXISTING = "adopted_existing"
    ALREADY_SEEDED = "already_seeded"
    EMAIL_TAKEN = "email_taken"
