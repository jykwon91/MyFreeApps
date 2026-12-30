"""What the operator seed found or did."""
from enum import StrEnum


class SeedOutcome(StrEnum):
    CREATED = "created"
    ADOPTED_EXISTING = "adopted_existing"
    ALREADY_SEEDED = "already_seeded"
    EMAIL_TAKEN = "email_taken"
