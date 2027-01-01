"""Rate-limit + CAPTCHA dependencies.

Thin wrappers around ``platform_shared`` services that close over app-local
``settings``. The scaffold has no public registration (single-user app) so the
Turnstile gate is only wired on forgot-password (for the admin operator).

Mirrors apps/myjobhunter/backend/app/core/rate_limit.py (name + thresholds only).
"""

import uuid

from fastapi import Depends, Request
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.core.auth_messages import RATE_LIMIT_GENERIC_DETAIL
from platform_shared.core.account_flow_limit_constants import (
    EMAIL_VERIFY_ATTEMPTS_PER_NETWORK,
    EMAIL_VERIFY_WINDOW_SECONDS,
    PASSWORD_RESET_ATTEMPTS_PER_NETWORK,
    PASSWORD_RESET_SUBMIT_WINDOW_SECONDS,
    PASSWORD_RESET_SUBMITS_PER_NETWORK,
    PASSWORD_RESET_WINDOW_SECONDS,
)
from platform_shared.core.health_limit_constants import HEALTH_CHECK_WINDOW_SECONDS, HEALTH_CHECKS_PER_NETWORK
from platform_shared.core.rate_limit import (
    ClientNetworkLimiter,
    RateLimiter,
    check_user_rate_limit,
    make_check_account_not_locked,
    make_check_client_network_limit,
    make_check_password_reset_limits,
    make_check_login_ip_limit,
    make_check_json_login_not_locked,
    make_require_turnstile,
)
from platform_shared.services.turnstile_service import verify_turnstile_token

from app.core.auth import current_active_user
from app.core.config import settings
from app.core.quick_list_constants import (
    CAPTURE_ATTEMPTS_PER_USER,
    CAPTURE_WINDOW_SECONDS,
    ENTRY_WRITE_ATTEMPTS_PER_USER,
    ENTRY_WRITE_WINDOW_SECONDS,
    LIST_WRITE_ATTEMPTS_PER_USER,
    LIST_WRITE_WINDOW_SECONDS,
    MANUAL_CATEGORIZE_ATTEMPTS_PER_USER,
    MANUAL_CATEGORIZE_WINDOW_SECONDS,
    READ_ATTEMPTS_PER_USER,
    READ_WINDOW_SECONDS,
    TEXT_EDIT_ATTEMPTS_PER_USER,
    TEXT_EDIT_WINDOW_SECONDS,
)
from app.db.session import get_db
from app.models.user.user import User
# Case-insensitive like fastapi-users, or changing one letter's case gets past the lock check.
from app.repositories.user.user_repo import get_by_email_ci as get_user_by_email


__all__ = [
    "RateLimiter",
    "RATE_LIMIT_GENERIC_DETAIL",
    "get_user_by_email",
    "login_limiter",
    "totp_limiter",
    "check_login_rate_limit",
    "check_totp_rate_limit",
    "check_account_not_locked",
    "check_totp_account_not_locked",
    "verify_turnstile_token",
    "require_turnstile",
    "password_reset_limiter",
    "email_verify_limiter",
    "password_reset_submit_limiter",
    "health_limiter",
    "check_password_reset_rate_limit",
    "check_email_verify_rate_limit",
    "check_health_rate_limit",
    "capture_limiter",
    "manual_categorize_limiter",
    "check_capture_rate_limit",
    "check_manual_categorize_rate_limit",
    "list_write_limiter",
    "entry_write_limiter",
    "read_limiter",
    "check_list_write_rate_limit",
    "check_entry_write_rate_limit",
    "check_read_rate_limit",
    "text_edit_limiter",
    "charge_text_edit",
]


# ---------------------------------------------------------------------------
# Pre-instantiated limiters
# ---------------------------------------------------------------------------

login_limiter = ClientNetworkLimiter(
    max_attempts=settings.login_rate_limit_threshold,
    window_seconds=settings.login_rate_limit_window_seconds,
)

# Mirrors MJH's totp_limiter (20 / 300s).
totp_limiter = ClientNetworkLimiter(max_attempts=20, window_seconds=300)


# ---------------------------------------------------------------------------
# Signed-out account emails and links (the fastapi-users routers in app.main)
# ---------------------------------------------------------------------------

# Forgot + reset password share one budget, request-verify-token + verify another
# (platform_shared.core.account_flow_limit_constants): each request for a link
# emails whatever address the caller names.
password_reset_limiter = ClientNetworkLimiter(
    max_attempts=PASSWORD_RESET_ATTEMPTS_PER_NETWORK, window_seconds=PASSWORD_RESET_WINDOW_SECONDS,
)
email_verify_limiter = ClientNetworkLimiter(
    max_attempts=EMAIL_VERIFY_ATTEMPTS_PER_NETWORK, window_seconds=EMAIL_VERIFY_WINDOW_SECONDS,
)
# Submitting the new password: its own, looser budget, so a reset refused for a weak or
# breached password doesn't use up the reset email's (platform_shared account_flow_limit_constants).
password_reset_submit_limiter = ClientNetworkLimiter(
    max_attempts=PASSWORD_RESET_SUBMITS_PER_NETWORK, window_seconds=PASSWORD_RESET_SUBMIT_WINDOW_SECONDS,
)
# GET /health opens a database session (platform_shared health_limit_constants).
health_limiter = ClientNetworkLimiter(max_attempts=HEALTH_CHECKS_PER_NETWORK, window_seconds=HEALTH_CHECK_WINDOW_SECONDS)
check_health_rate_limit = make_check_client_network_limit(health_limiter, "Health check")
check_password_reset_rate_limit = make_check_password_reset_limits(password_reset_limiter, password_reset_submit_limiter)
check_email_verify_rate_limit = make_check_client_network_limit(email_verify_limiter, "Email verification")


# ---------------------------------------------------------------------------
# Signed-in capture (keyed by user id: bearer-gated, see check_user_rate_limit)
# ---------------------------------------------------------------------------

# Each capture starts a Claude call; the budget stops a runaway client, not a day of offline notes.
capture_limiter = RateLimiter(max_attempts=CAPTURE_ATTEMPTS_PER_USER, window_seconds=CAPTURE_WINDOW_SECONDS)
manual_categorize_limiter = RateLimiter(
    max_attempts=MANUAL_CATEGORIZE_ATTEMPTS_PER_USER, window_seconds=MANUAL_CATEGORIZE_WINDOW_SECONDS,
)


list_write_limiter = RateLimiter(max_attempts=LIST_WRITE_ATTEMPTS_PER_USER, window_seconds=LIST_WRITE_WINDOW_SECONDS)
entry_write_limiter = RateLimiter(
    max_attempts=ENTRY_WRITE_ATTEMPTS_PER_USER, window_seconds=ENTRY_WRITE_WINDOW_SECONDS,
)
# GET /entries can also start a retry sweep, so reads are budgeted too.
read_limiter = RateLimiter(max_attempts=READ_ATTEMPTS_PER_USER, window_seconds=READ_WINDOW_SECONDS)


# Each text edit can start a Claude call (a re-sort), so it has a budget of its own.
text_edit_limiter = RateLimiter(max_attempts=TEXT_EDIT_ATTEMPTS_PER_USER, window_seconds=TEXT_EDIT_WINDOW_SECONDS)


def charge_text_edit(user_id: uuid.UUID) -> None:
    """Charge a PATCH that sends text (429 when spent), before anything is saved or re-sorted."""
    check_user_rate_limit(user_id, text_edit_limiter)


async def check_list_write_rate_limit(user: User = Depends(current_active_user)) -> None:
    check_user_rate_limit(user.id, list_write_limiter)


async def check_entry_write_rate_limit(user: User = Depends(current_active_user)) -> None:
    check_user_rate_limit(user.id, entry_write_limiter)


async def check_read_rate_limit(user: User = Depends(current_active_user)) -> None:
    check_user_rate_limit(user.id, read_limiter)


async def check_capture_rate_limit(user: User = Depends(current_active_user)) -> None:
    check_user_rate_limit(user.id, capture_limiter)


async def check_manual_categorize_rate_limit(user: User = Depends(current_active_user)) -> None:
    check_user_rate_limit(user.id, manual_categorize_limiter)


# ---------------------------------------------------------------------------
# Turnstile (wired on forgot-password only — no public registration)
# ---------------------------------------------------------------------------


async def _verify_turnstile(*args: object, **kwargs: object) -> tuple[bool, list[str]]:
    # Resolve the module-level name at call time so tests can keep patching
    # ``app.core.rate_limit.verify_turnstile_token``.
    return await verify_turnstile_token(*args, **kwargs)  # type: ignore[arg-type]


# Shared factory (platform_shared.core.rate_limit): no-op when the secret is
# empty; 400 on missing token / captcha_expired_please_retry /
# captcha_verification_failed; 503 captcha_service_misconfigured + an ERROR log
# on a bad secret.
require_turnstile = make_require_turnstile(
    lambda: settings.turnstile_secret_key,
    verify=_verify_turnstile,
)


# ---------------------------------------------------------------------------
# Login throttle + lockout
# ---------------------------------------------------------------------------


_check_login_ip_limit = make_check_login_ip_limit(login_limiter)


async def check_login_rate_limit(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> None:
    await _check_login_ip_limit(request, db)


_check_totp_ip_limit = make_check_login_ip_limit(totp_limiter, extra_metadata={"gate": "totp"})


async def check_totp_rate_limit(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> None:
    await _check_totp_ip_limit(request, db)


# The lambda looks the function up at call time, so tests can patch it here.
_check_json_login_not_locked = make_check_json_login_not_locked(
    lambda db, email: get_user_by_email(db, email),
)


async def check_totp_account_not_locked(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> None:
    """Reject JSON logins for locked accounts."""
    await _check_json_login_not_locked(request, db)


# The lambda looks the function up at call time, so tests can patch it here.
_check_form_login_not_locked = make_check_account_not_locked(
    lambda db, email: get_user_by_email(db, email),
)


async def check_account_not_locked(
    request: Request,
    credentials: OAuth2PasswordRequestForm = Depends(),
    db: AsyncSession = Depends(get_db),
) -> None:
    await _check_form_login_not_locked(credentials, db, request)
