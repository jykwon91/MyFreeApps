"""Rate-limit + CAPTCHA dependencies.

Thin wrappers around ``platform_shared`` services that close over app-local
``settings``. The scaffold has no public registration (single-user app) so the
Turnstile gate is only wired on forgot-password (for the admin operator).

Mirrors apps/myjobhunter/backend/app/core/rate_limit.py (name + thresholds only).
"""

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
from app.core.food_log_constants import (
    EXPORT_ATTEMPTS_PER_USER,
    EXPORT_WINDOW_SECONDS,
    EXTRACT_ATTEMPTS_PER_USER,
    EXTRACT_WINDOW_SECONDS,
    LOOKUP_ATTEMPTS_PER_USER,
    LOOKUP_WINDOW_SECONDS,
    READ_ATTEMPTS_PER_USER,
    READ_WINDOW_SECONDS,
    UPLOAD_ATTEMPTS_PER_USER,
    UPLOAD_WINDOW_SECONDS,
    WRITE_ATTEMPTS_PER_USER,
    WRITE_WINDOW_SECONDS,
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
# Signed-in routes (keyed by user id: bearer-gated, see check_user_rate_limit)
# ---------------------------------------------------------------------------

write_limiter = RateLimiter(max_attempts=WRITE_ATTEMPTS_PER_USER, window_seconds=WRITE_WINDOW_SECONDS)
read_limiter = RateLimiter(max_attempts=READ_ATTEMPTS_PER_USER, window_seconds=READ_WINDOW_SECONDS)
# Each lookup may reach OpenStreetMap; the daily cap in the database is the hard bound, this stops a loop.
lookup_limiter = RateLimiter(max_attempts=LOOKUP_ATTEMPTS_PER_USER, window_seconds=LOOKUP_WINDOW_SECONDS)
# Each extraction is a Claude call; the daily cap in the database is the hard bound, this stops a loop.
extract_limiter = RateLimiter(max_attempts=EXTRACT_ATTEMPTS_PER_USER, window_seconds=EXTRACT_WINDOW_SECONDS)
# Each export reads every row and, as a zip, every photo from storage.
export_limiter = RateLimiter(max_attempts=EXPORT_ATTEMPTS_PER_USER, window_seconds=EXPORT_WINDOW_SECONDS)
# Each upload decodes and re-encodes an image.
upload_limiter = RateLimiter(max_attempts=UPLOAD_ATTEMPTS_PER_USER, window_seconds=UPLOAD_WINDOW_SECONDS)


async def check_write_rate_limit(user: User = Depends(current_active_user)) -> None:
    check_user_rate_limit(user.id, write_limiter)


async def check_read_rate_limit(user: User = Depends(current_active_user)) -> None:
    check_user_rate_limit(user.id, read_limiter)


async def check_lookup_rate_limit(user: User = Depends(current_active_user)) -> None:
    check_user_rate_limit(user.id, lookup_limiter)


async def check_extract_rate_limit(user: User = Depends(current_active_user)) -> None:
    check_user_rate_limit(user.id, extract_limiter)


async def check_export_rate_limit(user: User = Depends(current_active_user)) -> None:
    check_user_rate_limit(user.id, export_limiter)


async def check_upload_rate_limit(user: User = Depends(current_active_user)) -> None:
    check_user_rate_limit(user.id, upload_limiter)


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
