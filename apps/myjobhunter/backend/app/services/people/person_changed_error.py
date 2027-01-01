from app.schemas.people.person_response import PersonResponse


class PersonChangedError(Exception):
    """The person changed since the version the caller sent, and the update would replace that change."""

    def __init__(self, current: PersonResponse) -> None:
        super().__init__(f"Person {current.id} changed since the version the caller read")
        self.current = current
