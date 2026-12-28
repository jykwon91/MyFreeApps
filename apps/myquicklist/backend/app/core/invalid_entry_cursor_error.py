"""Raised when ``GET /entries`` gets a cursor it did not hand out."""


class InvalidEntryCursorError(ValueError):
    """The cursor isn't one the list returned (edited, truncated or made up). The route maps it to HTTP 400."""
