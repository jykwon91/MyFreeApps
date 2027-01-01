"""An uploaded photo is over the byte or pixel cap; ``reason`` is the message the client is shown."""


class PhotoTooLargeError(Exception):
    def __init__(self, reason: str) -> None:
        self.reason = reason
        super().__init__(reason)
