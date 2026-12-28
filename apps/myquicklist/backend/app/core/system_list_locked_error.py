"""Raised on renaming or re-kinding the built-in Unsorted list. HTTP 409."""


class SystemListLockedError(ValueError):
    pass
