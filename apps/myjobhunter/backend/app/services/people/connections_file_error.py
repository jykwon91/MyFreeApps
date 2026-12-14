"""A connections upload that can't be imported; the message is shown to the user."""


class ConnectionsFileError(ValueError):
    def __init__(self, message: str, *, status_code: int = 422) -> None:
        super().__init__(message)
        self.status_code = status_code
