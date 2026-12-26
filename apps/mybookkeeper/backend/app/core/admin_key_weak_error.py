"""Raised at boot when ``ADMIN_API_KEY`` is set but too short to resist guessing."""


class AdminApiKeyTooShortError(RuntimeError):
    pass
