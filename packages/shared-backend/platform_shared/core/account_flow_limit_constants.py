"""Per-network budgets for the signed-out account emails and links every app serves.

``POST /auth/forgot-password`` (it sends an email to whatever address the caller
names) has a tight budget. ``/auth/reset-password`` has its own, looser one: a
reset refused for a weak or breached password still spends an attempt, and a
real user may need several tries, so sharing the email's budget would lock them
out. ``POST /auth/request-verify-token`` and ``/auth/verify`` share a third.
Both are ``ClientNetworkLimiter``s, so the IPv6 /48 around a network gets
``CLIENT_NETWORK_WIDE_BUDGET_MULTIPLIER`` times as many.
"""
from typing import Final

PASSWORD_RESET_ATTEMPTS_PER_NETWORK: Final = 5
PASSWORD_RESET_WINDOW_SECONDS: Final = 60 * 60

PASSWORD_RESET_SUBMITS_PER_NETWORK: Final = 20
PASSWORD_RESET_SUBMIT_WINDOW_SECONDS: Final = 60 * 60

EMAIL_VERIFY_ATTEMPTS_PER_NETWORK: Final = 10
EMAIL_VERIFY_WINDOW_SECONDS: Final = 60 * 60

# fastapi-users' reset router serves POST /forgot-password and POST /reset-password.
PASSWORD_RESET_SUBMIT_PATH_SUFFIX: Final = "/reset-password"
