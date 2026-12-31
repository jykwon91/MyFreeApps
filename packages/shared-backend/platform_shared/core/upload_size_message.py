"""Wording for "this upload is too large", shared by the routes and the services.

A route refuses an oversized file while reading it, before the service sees the bytes, so both
have to say the same thing for the same limit.
"""


def exceeds_limit_message(subject: str, max_bytes: int) -> str:
    """``"<subject> exceeds <N>MB limit"`` for a limit of ``max_bytes``."""
    return f"{subject} exceeds {max_bytes // (1024 * 1024)}MB limit"
