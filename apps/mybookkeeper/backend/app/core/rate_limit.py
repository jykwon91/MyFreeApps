"""MBK rate-limit + login-throttle wrapper over :mod:`platform_shared.core.rate_limit`.

After PR M6 the pure token-bucket implementation, the per-IP login
throttle, the registration / password-reset / Turnstile gates, and the
account-lockout dependency all live in ``platform_shared``. This module
keeps the parts that legitimately depend on MBK config + MBK's user
repository:

  * pre-instantiated ``RateLimiter`` / ``ClientNetworkLimiter`` instances at
    MBK's policy thresholds (``login``: 10 / 5 min, ``register``: 5 / 1 h, etc.)
  * thin dependency bodies that close over MBK-local symbols
    (``verify_turnstile_token``, ``get_user_by_email``)
    so existing tests can keep monkeypatching them via
    ``patch("app.core.rate_limit.<symbol>", ...)``
  * ``settings.turnstile_secret_key`` lookup is lazy so
    ``patch.object(settings, "turnstile_secret_key", "...")`` still
    works during a single request.

Existing call sites inside MBK (``app.main``, ``app.api.totp``, route
gates, tests) keep their imports — every public name from before M6
still resolves here.
"""

from fastapi import Depends, HTTPException, Request
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.core.auth_messages import RATE_LIMIT_GENERIC_DETAIL
from platform_shared.core.account_flow_limit_constants import (
    EMAIL_VERIFY_ATTEMPTS_PER_NETWORK,
    EMAIL_VERIFY_WINDOW_SECONDS,
    PASSWORD_RESET_SUBMIT_WINDOW_SECONDS,
    PASSWORD_RESET_SUBMITS_PER_NETWORK,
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
from app.core.lease_email_limit_constants import (
    LEASE_EMAIL_PER_LEASE_MAX_PER_HOUR,
    LEASE_EMAIL_PER_LEASE_WINDOW_SECONDS,
    LEASE_EMAIL_PER_USER_MAX_PER_HOUR,
    LEASE_EMAIL_PER_USER_WINDOW_SECONDS,
)
from app.core.sms_consent_constants import (
    SMS_SIGNUP_RATE_LIMIT_MAX,
    SMS_SIGNUP_RATE_LIMIT_WINDOW_SECONDS,
)
from app.core.sms_signup_link_constants import (
    SMS_SIGNUP_LINK_CHECK_RATE_LIMIT_MAX,
    SMS_SIGNUP_LINK_CHECK_RATE_LIMIT_WINDOW_SECONDS,
)
from app.core.welcome_manual_constants import (
    WELCOME_MANUAL_EMAIL_ORG_MAX_PER_DAY,
    WELCOME_MANUAL_EMAIL_ORG_WINDOW_SECONDS,
    WELCOME_MANUAL_EMAIL_USER_MAX_PER_HOUR,
    WELCOME_MANUAL_EMAIL_USER_WINDOW_SECONDS,
)
from app.db.session import get_db
# Case-insensitive like fastapi-users, or changing one letter's case gets past the lock check.
from app.repositories.user.user_repo import get_by_email_ci as get_user_by_email


__all__ = [
    "ClientNetworkLimiter",
    "RateLimiter",
    "RATE_LIMIT_GENERIC_DETAIL",
    "verify_turnstile_token",
    "get_user_by_email",
    "login_limiter",
    "totp_limiter",
    "register_limiter",
    "password_reset_limiter",
    "export_limiter",
    "utility_plan_extract_limiter",
    "insurance_policy_extract_limiter",
    "mortgage_statement_extract_limiter",
    "utility_offer_search_limiter",
    "lease_placeholder_suggest_limiter",
    "document_re_extract_limiter",
    "admin_db_key_failure_limiter",
    "sms_signup_limiter",
    "sms_signup_link_check_limiter",
    "welcome_manual_email_user_limiter",
    "welcome_manual_email_org_limiter",
    "lease_email_per_lease_limiter",
    "lease_email_per_user_limiter",
    "require_turnstile",
    "check_login_rate_limit",
    "check_totp_rate_limit",
    "check_password_reset_rate_limit",
    "check_register_rate_limit",
    "check_account_not_locked",
    "check_totp_account_not_locked",
    "email_verify_limiter",
    "password_reset_submit_limiter",
    "health_limiter",
    "invite_info_limiter",
    "welcome_manual_gate_limiter",
    "public_listing_limiter",
    "calendar_feed_limiter",
    "gmail_callback_limiter",
    "check_email_verify_rate_limit",
    "check_health_rate_limit",
    "check_invite_info_rate_limit",
    "check_welcome_manual_gate_rate_limit",
    "check_public_listing_rate_limit",
    "check_calendar_feed_rate_limit",
    "check_gmail_callback_rate_limit",
]


# ---------------------------------------------------------------------------
# MBK rate-limit policy — pre-instantiated limiters
# ---------------------------------------------------------------------------

# Anonymous auth gates: per client network, plus 5x that shared by its IPv6 /48.
login_limiter = ClientNetworkLimiter(max_attempts=10, window_seconds=300)
totp_limiter = ClientNetworkLimiter(max_attempts=20, window_seconds=300)
register_limiter = ClientNetworkLimiter(max_attempts=5, window_seconds=3600)
password_reset_limiter = ClientNetworkLimiter(max_attempts=5, window_seconds=3600)
export_limiter = RateLimiter(max_attempts=20, window_seconds=3600)
# Above what working through a day's applicants takes, re-hiding included.
reveal_limiter = RateLimiter(max_attempts=60, window_seconds=3600)
# Each call is a paid model request against a document the caller already has.
# The daily upload cap bounds how many distinct documents exist but not how
# many times one is re-read, so this bounds the re-reads.
utility_plan_extract_limiter = RateLimiter(max_attempts=30, window_seconds=3600)
# Same reasoning for the declarations page a policy is read off. Its own bucket
# rather than a shared one so a morning spent re-reading Electricity Facts
# Labels cannot lock the operator out of recording an insurance policy.
insurance_policy_extract_limiter = RateLimiter(max_attempts=30, window_seconds=3600)
# And again for a mortgage statement. Its own bucket for the same reason: these
# arrive in a batch — one statement per property, all mailed the same week — so
# a session spent recording loans must not spend the insurance allowance.
mortgage_statement_extract_limiter = RateLimiter(max_attempts=30, window_seconds=3600)
# Each search fans out to one Power to Choose request per distinct property ZIP.
# The client's 15-minute cache absorbs ordinary page views, so this only bounds
# a caller deliberately hammering the PUCT host through us.
utility_offer_search_limiter = RateLimiter(max_attempts=60, window_seconds=3600)
# Each call reads every source file of a lease template and makes a paid model
# request, and the host can re-run it on the same template as often as they like.
lease_placeholder_suggest_limiter = RateLimiter(max_attempts=30, window_seconds=3600)
# Re-reading a stored document is a paid model request that the upload cap
# never sees, since the file is already stored.
document_re_extract_limiter = RateLimiter(max_attempts=60, window_seconds=3600)
# Wrong guest welcome-manual PINs, per client network and its IPv6 /48: the
# middle of three limits (see welcome_manual_share_service). The lockout per
# (guide, client network) stops one client guessing one guide; this stops it
# sweeping many guides; each guide's freeze caps the wrong PINs every network
# together can make against its PIN, so holding many networks doesn't buy an
# unbounded number of guesses. Only wrong PINs are recorded, so a guest
# reopening their guide is never slowed.
# The budget is checked before the PIN is and charged after a wrong one, so a
# concurrent burst can pass it by a few guesses; the two per-guide limits are
# row-locked and exact, and share tokens are 192-bit, so the extra guesses
# can't be aimed at an unknown guide.
welcome_manual_unlock_limiter = ClientNetworkLimiter(max_attempts=20, window_seconds=900)
# Wrong X-Admin-Api-Key attempts on /admin/db/*, per client network. Only failures
# are recorded, so the operator's tooling is never slowed by correct requests.
# One operator never needs a neighbour's budget, so the /48 gets only 4x.
admin_db_key_failure_limiter = ClientNetworkLimiter(
    max_attempts=10, window_seconds=900, wide_max_attempts=40,
)
# The public text sign-up page (``POST /sms-consents/public``), per client network.
sms_signup_limiter = ClientNetworkLimiter(
    max_attempts=SMS_SIGNUP_RATE_LIMIT_MAX,
    window_seconds=SMS_SIGNUP_RATE_LIMIT_WINDOW_SECONDS,
)
# Opening a tenant's own sign-up link (``GET /sms-consents/public/{token}``),
# per client network. Its send counts against ``sms_signup_limiter``.
sms_signup_link_check_limiter = ClientNetworkLimiter(
    max_attempts=SMS_SIGNUP_LINK_CHECK_RATE_LIMIT_MAX,
    window_seconds=SMS_SIGNUP_LINK_CHECK_RATE_LIMIT_WINDOW_SECONDS,
)
# request-verify-token + verify share one budget
# (platform_shared.core.account_flow_limit_constants): each request for a link
# emails whatever address the caller names.
email_verify_limiter = ClientNetworkLimiter(
    max_attempts=EMAIL_VERIFY_ATTEMPTS_PER_NETWORK, window_seconds=EMAIL_VERIFY_WINDOW_SECONDS,
)
# Token lookups a signed-out caller can make. An organization invite's preview is
# tight like MJH's (30 / 5 min): one invitee opens it a few times.
invite_info_limiter = ClientNetworkLimiter(max_attempts=30, window_seconds=300)
# A guest guide's share gate and every PIN try. Looser: a rental's guests share its
# Wi-Fi (one IPv4 address) and the page asks for the PIN again on every refresh. This
# only bounds indexed token reads; PIN guessing is bounded by the per-(guide, network)
# lockout, welcome_manual_unlock_limiter, the per-guide freeze and 192-bit tokens.
welcome_manual_gate_limiter = ClientNetworkLimiter(max_attempts=120, window_seconds=300)
# Public reads: a listing's inquiry-form header, and a calendar feed polled by
# booking channels (Airbnb, Google Calendar). A channel fetches each feed a few
# times an hour from shared servers, so this is well above that and only stops floods.
public_listing_limiter = ClientNetworkLimiter(max_attempts=120, window_seconds=300)
calendar_feed_limiter = ClientNetworkLimiter(max_attempts=120, window_seconds=300)
# Google's OAuth redirect back after connecting Gmail: one per connect.
gmail_callback_limiter = ClientNetworkLimiter(max_attempts=30, window_seconds=300)
check_email_verify_rate_limit = make_check_client_network_limit(email_verify_limiter, "Email verification")
# Submitting the new password: its own, looser budget, so a reset refused for a weak or
# breached password doesn't use up the reset email's (platform_shared account_flow_limit_constants).
password_reset_submit_limiter = ClientNetworkLimiter(
    max_attempts=PASSWORD_RESET_SUBMITS_PER_NETWORK, window_seconds=PASSWORD_RESET_SUBMIT_WINDOW_SECONDS,
)
# GET /health opens a database session (platform_shared health_limit_constants).
health_limiter = ClientNetworkLimiter(max_attempts=HEALTH_CHECKS_PER_NETWORK, window_seconds=HEALTH_CHECK_WINDOW_SECONDS)
check_health_rate_limit = make_check_client_network_limit(health_limiter, "Health check")
check_password_reset_rate_limit = make_check_password_reset_limits(password_reset_limiter, password_reset_submit_limiter)
check_invite_info_rate_limit = make_check_client_network_limit(invite_info_limiter, "Organization invite preview")
check_welcome_manual_gate_rate_limit = make_check_client_network_limit(welcome_manual_gate_limiter, "Guest guide share link")
check_public_listing_rate_limit = make_check_client_network_limit(public_listing_limiter, "Public listing")
check_calendar_feed_rate_limit = make_check_client_network_limit(calendar_feed_limiter, "Calendar feed")
check_gmail_callback_rate_limit = make_check_client_network_limit(gmail_callback_limiter, "Gmail OAuth callback")
# Emailing a guide sends platform mail with a PDF to any address the host types.
welcome_manual_email_user_limiter = RateLimiter(
    max_attempts=WELCOME_MANUAL_EMAIL_USER_MAX_PER_HOUR,
    window_seconds=WELCOME_MANUAL_EMAIL_USER_WINDOW_SECONDS,
)
welcome_manual_email_org_limiter = RateLimiter(
    max_attempts=WELCOME_MANUAL_EMAIL_ORG_MAX_PER_DAY,
    window_seconds=WELCOME_MANUAL_EMAIL_ORG_WINDOW_SECONDS,
)
# Emailing a lease to its tenant (manual send or extension addendum): per lease and per user.
lease_email_per_lease_limiter = RateLimiter(
    max_attempts=LEASE_EMAIL_PER_LEASE_MAX_PER_HOUR,
    window_seconds=LEASE_EMAIL_PER_LEASE_WINDOW_SECONDS,
)
lease_email_per_user_limiter = RateLimiter(
    max_attempts=LEASE_EMAIL_PER_USER_MAX_PER_HOUR,
    window_seconds=LEASE_EMAIL_PER_USER_WINDOW_SECONDS,
)


# ---------------------------------------------------------------------------
# FastAPI dependencies
#
# Limiters go to the shared factories directly; to change one in a test, patch its
# ``check``. Symbols tests replace on this module (``verify_turnstile_token``,
# ``get_user_by_email``, ``settings``) are looked up when the dependency runs.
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


async def check_welcome_manual_unlock_not_blocked(request: Request) -> None:
    """Refuse a client that has used up its wrong-PIN budget. Records nothing."""
    if welcome_manual_unlock_limiter.retry_after_seconds(request) is not None:
        raise HTTPException(status_code=429, detail=RATE_LIMIT_GENERIC_DETAIL)


def record_failed_welcome_manual_unlock(request: Request) -> None:
    """Charge one wrong PIN to the client's network and /48 (429 if that fills one mid-race)."""
    welcome_manual_unlock_limiter.check(request)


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


async def check_register_rate_limit(request: Request) -> None:
    register_limiter.check(request)
    await require_turnstile(request)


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
