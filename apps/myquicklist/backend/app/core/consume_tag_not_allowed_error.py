"""Raised on tagging an entry whose list isn't a watch-and-listen list. HTTP 422."""


class ConsumeTagNotAllowedError(ValueError):
    pass
