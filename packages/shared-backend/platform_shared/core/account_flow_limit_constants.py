"""Per-network budgets for the signed-out account emails and links every app serves.

``POST /auth/forgot-password`` and ``/auth/reset-password`` share one budget, and
``POST /auth/request-verify-token`` and ``/auth/verify`` share another. Each
request for a link sends an email to whatever address the caller names, so the
budgets are tight; a real user needs one or two of each per sign-up or reset.
Both are ``ClientNetworkLimiter``s, so the IPv6 /48 around a network gets
``CLIENT_NETWORK_WIDE_BUDGET_MULTIPLIER`` times as many.
"""
from typing import Final

PASSWORD_RESET_ATTEMPTS_PER_NETWORK: Final = 5
PASSWORD_RESET_WINDOW_SECONDS: Final = 60 * 60

EMAIL_VERIFY_ATTEMPTS_PER_NETWORK: Final = 10
EMAIL_VERIFY_WINDOW_SECONDS: Final = 60 * 60
