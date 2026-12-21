class AiQuotaExceeded(Exception):
    """A daily AI cap refused the call. ``retry_after_seconds`` is the time to 00:00 UTC."""

    def __init__(self, *, code: str, message: str, retry_after_seconds: int) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.retry_after_seconds = retry_after_seconds
