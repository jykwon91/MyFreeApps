"""MGA rate-limit + CAPTCHA dependencies.

Thin wrappers around ``platform_shared`` services that close over MGA-local
``settings``. MGA has no public registration (single-user app); the
Turnstile gate is wired on forgot-password (full-auth mode) and on the public
WoW item reader (both modes).

Mirrors apps/myjobhunter/backend/app/core/rate_limit.py (name + thresholds only).
"""

from fastapi import Depends, HTTPException, Request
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
    check_client_network_limit,
    check_with_retry_after,
    make_check_account_not_locked,
    make_check_client_network_limit,
    make_check_password_reset_limits,
    make_check_login_ip_limit,
    make_check_json_login_not_locked,
    make_require_turnstile,
)
from platform_shared.services.turnstile_service import verify_turnstile_token

from app.core.config import settings
from app.core.wow_chat_limits import WOW_CHAT_TURNSTILE_ACTION
from app.db.session import get_db
# Case-insensitive like fastapi-users, or changing one letter's case gets past the lock check.
from app.repositories.user.user_repo import get_by_email_ci as get_user_by_email


__all__ = [
    "ClientNetworkLimiter",
    "check_client_network_limit",
    "check_with_retry_after",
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
    "require_wow_chat_turnstile",
    "password_reset_limiter",
    "email_verify_limiter",
    "password_reset_submit_limiter",
    "health_limiter",
    "check_password_reset_rate_limit",
    "check_email_verify_rate_limit",
    "check_health_rate_limit",
    "public_read_limiter",
    "public_asset_limiter",
    "check_public_read_rate_limit",
    "check_public_asset_rate_limit",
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
# Signed-out public reads (settings.public_read_* / public_asset_*)
# ---------------------------------------------------------------------------

public_read_limiter = ClientNetworkLimiter(
    max_attempts=settings.public_read_rate_limit_threshold,
    window_seconds=settings.public_read_rate_limit_window_seconds,
    # Thousands per window: a per-/64 share would separate nobody, so one budget per /48.
    wide_network_only=True,
)
public_asset_limiter = ClientNetworkLimiter(
    max_attempts=settings.public_asset_rate_limit_threshold,
    window_seconds=settings.public_asset_rate_limit_window_seconds,
    # Thousands per window: a per-/64 share would separate nobody, so one budget per /48.
    wide_network_only=True,
)
check_public_read_rate_limit = make_check_client_network_limit(public_read_limiter, "Public reads")
check_public_asset_rate_limit = make_check_client_network_limit(public_asset_limiter, "Public assets")


# ---------------------------------------------------------------------------
# Turnstile (forgot-password + public WoW item reader)
# ---------------------------------------------------------------------------


async def _verify_turnstile(*args: object, **kwargs: object) -> tuple[bool, list[str]]:
    # Resolve the module-level name at call time so tests can keep patching
    # ``app.core.rate_limit.verify_turnstile_token``.
    return await verify_turnstile_token(*args, **kwargs)  # type: ignore[arg-type]


# Shared factory (platform_shared.core.rate_limit): no-op when the secret is
# empty; 400 on missing token / captcha_expired_please_retry /
# captcha_verification_failed; 503 captcha_service_misconfigured + an ERROR log
# on a bad secret. Used by forgot-password AND the public WoW item reader.
require_turnstile = make_require_turnstile(
    lambda: settings.turnstile_secret_key,
    verify=_verify_turnstile,
)

# The WoW "Ask" chat's own widget action, so a token minted for another form
# on the site can't be spent on a chat message.
require_wow_chat_turnstile = make_require_turnstile(
    lambda: settings.turnstile_secret_key,
    verify=_verify_turnstile,
    expected_action=WOW_CHAT_TURNSTILE_ACTION,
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
