"""Raised when a list endpoint gets a cursor it did not hand out."""


class InvalidCursorError(ValueError):
    """The cursor isn't one a list returned (edited, truncated or made up). The route maps it to HTTP 400."""
