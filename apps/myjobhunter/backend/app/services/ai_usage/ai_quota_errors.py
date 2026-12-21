class AiQuotaExceeded(Exception):
    """A daily AI cap refused the call.

    ``retry_after_seconds`` is the time to 00:00 UTC, or None when the AI is switched
    off and nothing resets it.
    """

    def __init__(self, *, code: str, message: str, retry_after_seconds: int | None) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.retry_after_seconds = retry_after_seconds
