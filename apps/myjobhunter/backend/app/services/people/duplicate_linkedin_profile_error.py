import uuid


class DuplicateLinkedInProfileError(Exception):
    """The user already saved this LinkedIn profile, as ``existing_id``."""

    def __init__(self, existing_id: uuid.UUID) -> None:
        super().__init__(f"LinkedIn profile already saved as person {existing_id}")
        self.existing_id = existing_id
