"""Raised when a request names a list the user doesn't have. HTTP 404."""


class ListNotFoundError(LookupError):
    pass
