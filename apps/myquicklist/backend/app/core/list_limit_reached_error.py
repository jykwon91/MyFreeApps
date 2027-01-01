"""Raised when adding a list would pass ``MAX_LISTS_PER_USER``. HTTP 409."""


class ListLimitReachedError(ValueError):
    pass
