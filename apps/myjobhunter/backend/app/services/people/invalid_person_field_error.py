class InvalidPersonFieldError(ValueError):
    """A value the schema can't judge on its own; ``field`` names the body key."""

    def __init__(self, field: str, message: str) -> None:
        super().__init__(message)
        self.field = field
        self.message = message
