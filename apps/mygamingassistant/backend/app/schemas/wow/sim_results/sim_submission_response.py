"""What a post changed."""
from pydantic import BaseModel


class SimSubmissionResponse(BaseModel):
    # Results written with new numbers, and ones left as they were.
    computed: int
    unchanged: int
    # This member's stored results that are no longer candidates.
    removed: int
    # Members whose stored results were dropped because their sheet changed.
    stale_members: int
