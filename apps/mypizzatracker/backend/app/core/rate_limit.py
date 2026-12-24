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
    make_check_account_not_locked,
    make_check_client_network_limit,
    make_check_password_reset_limits,
    make_check_login_ip_limit,
    make_check_json_login_not_locked,
    make_require_turnstile,
)
from platform_shared.services.turnstile_service import verify_turnstile_token

from app.core.config import settings
from app.db.session import get_db
# Case-insensitive like fastapi-users, or changing one letter's case gets past the lock check.
from app.repositories.user.user_repo import get_by_email_ci as get_user_by_email


__all__ = [
    "RateLimiter",
    "RATE_LIMIT_GENERIC_DETAIL",
    "get_user_by_email",
    "login_limiter",
    "totp_limiter",
    "public_order_limiter",
    "public_lookup_limiter",
    "public_lookup_global_limiter",
    "check_login_rate_limit",
    "check_totp_rate_limit",
    "check_account_not_locked",
    "check_totp_account_not_locked",
    "check_public_order_rate_limit",
    "check_public_lookup_rate_limit",
    "verify_turnstile_token",
    "require_turnstile",
    "password_reset_limiter",
    "email_verify_limiter",
    "password_reset_submit_limiter",
    "health_limiter",
    "check_password_reset_rate_limit",
    "check_email_verify_rate_limit",
    "check_health_rate_limit",
    "public_read_limiter",
    "check_public_read_rate_limit",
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

# Anonymous customer-facing endpoints (app/api/public.py). These have no auth
# and touch persistence, so they are throttled per client network (and its
# IPv6 /48) to blunt automated abuse:
#   - order placement: flood → slot-capacity exhaustion (business DoS) + junk
#     customer rows. 8 / 5 min is generous for a real customer (1-3 orders).
#   - phone lookup: a PII/existence oracle (name + order shape by phone). 12 /
#     5 min covers a customer correcting a typo while blocking mass enumeration.
#     Its /48 gets 4x rather than the usual 5x: neighbours rarely order at once.
#     A ceiling across every client caps enumeration from many networks; going
#     over it only skips the "welcome back" pre-fill, never blocks an order.
# Turnstile is intentionally NOT wired on these anonymous customer routes: the
# public order bundle sends no token, so gating them on the secret would break
# ordering the moment TURNSTILE_SECRET_KEY is set. Bot management for anonymous
# public traffic belongs at the Cloudflare edge; the per-IP throttle is the
# proportionate in-app control.
public_order_limiter = ClientNetworkLimiter(max_attempts=8, window_seconds=300)
public_lookup_limiter = ClientNetworkLimiter(max_attempts=12, window_seconds=300, wide_max_attempts=48)
public_lookup_global_limiter = RateLimiter(
    max_attempts=settings.public_lookup_global_threshold,
    window_seconds=settings.public_lookup_global_window_seconds,
)
# The ceiling's one bucket: it is shared by every client.
_EVERY_CLIENT = "every-client"
# The menu, the current drop and an order's confirmation page: reads, so only
# floods are refused. 120 / 5 min is far above a customer refreshing their order.
public_read_limiter = ClientNetworkLimiter(max_attempts=120, window_seconds=300)
check_public_read_rate_limit = make_check_client_network_limit(public_read_limiter, "Public reads")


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


# ---------------------------------------------------------------------------
# Public (anonymous) customer-endpoint throttles
# ---------------------------------------------------------------------------


async def check_public_order_rate_limit(request: Request) -> None:
    """Per-network throttle for anonymous order placement (POST /public/orders).

    Blunts order-flood → slot-capacity exhaustion and junk-customer-row
    writes. Raises the shared generic 429 on over-limit.
    """
    public_order_limiter.check(request)


async def check_public_lookup_rate_limit(request: Request) -> None:
    """Throttle the anonymous phone lookup (GET /public/customers/lookup).

    The lookup is an existence/PII oracle keyed on a low-entropy phone
    number. The per-network budget caps how fast one source can enumerate;
    the ceiling caps everyone together, for a botnet or proxy pool. The
    network is checked first, so one source is refused by its own budget
    before it can spend the ceiling. Raises the shared generic 429.
    """
    public_lookup_limiter.check(request)
    public_lookup_global_limiter.check(_EVERY_CLIENT)
