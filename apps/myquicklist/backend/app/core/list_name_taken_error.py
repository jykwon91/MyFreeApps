"""Raised when a list would share its name (any case) with another of the user's lists. HTTP 409."""


class ListNameTakenError(ValueError):
    pass
