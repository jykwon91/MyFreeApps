"""In-memory rate limiter and login-throttle factories.

Two layers live here:

1. ``RateLimiter`` — a pure token-bucket implementation, defined in
   ``platform_shared.core.rate_limiter`` and re-exported here. Its 429 uses
   the shared ``RATE_LIMIT_GENERIC_DETAIL``.

2. ``make_*`` factories — return FastAPI dependencies. Each app provides
   its own thresholds, secret key, user-lookup callable, and (where
   applicable) auth-event logger when wiring the factory into its own
   thin ``app/core/rate_limit.py`` wrapper. The shared module deliberately
   does NOT import any app's ``settings``, repositories, or session
   factory.

In-process state — ``_buckets`` is a module-local dict on each
``RateLimiter`` instance, so the limiter is per-worker. Multi-worker /
multi-host coordination (Redis backend) is intentionally out of scope.
"""
import json
import logging
import uuid
from datetime import datetime, timezone
from typing import Any, Awaitable, Callable, Mapping

from fastapi import HTTPException, Request
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.core.account_flow_limit_constants import PASSWORD_RESET_SUBMIT_PATH_SUFFIX
from platform_shared.core.auth_events import AuthEventType
from platform_shared.core.auth_messages import RATE_LIMIT_GENERIC_DETAIL
from platform_shared.core.client_network import client_network_key, client_wide_network_key
from platform_shared.core.client_network_constants import CLIENT_NETWORK_WIDE_BUDGET_MULTIPLIER
from platform_shared.core.json_content_type import is_json_content_type
from platform_shared.core.limit_refusal_log import log_limit_refusal
from platform_shared.core.rate_limiter import RateLimiter
from platform_shared.core.request_utils import get_client_ip
from platform_shared.core.storable_text import is_storable_text
from platform_shared.services.auth_event_service import log_auth_event
from platform_shared.services.turnstile_service import (
    TURNSTILE_PROVIDER_UNAVAILABLE_CODE,
    verify_turnstile_token,
)

logger = logging.getLogger(__name__)


class ClientNetworkLimiter:
    """A per-client budget charged to the caller's network and to the /48 around it.

    ``client_network_key`` (the IPv4 address or IPv6 /64) gets
    ``max_attempts`` per window. A /48 holds 65,536 /64s, so it also shares
    ``wide_max_attempts`` across all of them (``client_wide_network_key``),
    by default ``CLIENT_NETWORK_WIDE_BUDGET_MULTIPLIER`` times as many. An
    IPv4 client's two keys are the same address, and the wider budget is
    never the one that refuses it.

    ``wide_network_only=True`` drops the per-/64 tier: one budget of
    ``max_attempts`` per IPv6 /48 (or IPv4 address). For budgets so large that a
    per-/64 share separates nobody (MGA's public reads, thousands per window);
    it also stores one key per /48 instead of one per /64.

    Usage::

        limiter = ClientNetworkLimiter(max_attempts=10, window_seconds=300)
        limiter.check(request)  # raises HTTPException(429) on over-limit
    """

    def __init__(
        self,
        max_attempts: int,
        window_seconds: int,
        *,
        wide_max_attempts: int | None = None,
        wide_network_only: bool = False,
    ) -> None:
        if max_attempts < 1:
            raise ValueError(f"max_attempts must be at least 1, got {max_attempts}")
        if wide_network_only:
            if wide_max_attempts is not None:
                raise ValueError("wide_network_only has one budget: pass max_attempts only")
            wide_max_attempts = max_attempts
        elif wide_max_attempts is None:
            wide_max_attempts = max_attempts * CLIENT_NETWORK_WIDE_BUDGET_MULTIPLIER
        if wide_max_attempts < max_attempts:
            raise ValueError("wide_max_attempts must be at least max_attempts")
        self._network: RateLimiter | None = None if wide_network_only else RateLimiter(max_attempts, window_seconds)
        self._wide_network = RateLimiter(wide_max_attempts, window_seconds)

    @property
    def max_attempts(self) -> int:
        """How many attempts one network (IPv4 address or IPv6 /64; the /48 when ``wide_network_only``) gets per window."""
        return (self._network or self._wide_network).max_attempts

    @property
    def wide_max_attempts(self) -> int:
        """How many attempts every /64 in one IPv6 /48 shares per window."""
        return self._wide_network.max_attempts

    @property
    def window_seconds(self) -> int:
        return self._wide_network.window_seconds

    def retry_after_seconds(self, request: Request) -> int | None:
        """Seconds until ``request``'s client may try again, or None. Records nothing."""
        waits = [
            wait
            for wait in (
                self._network.retry_after_seconds(client_network_key(request)) if self._network else None,
                self._wide_network.retry_after_seconds(client_wide_network_key(request)),
            )
            if wait is not None
        ]
        return max(waits) if waits else None

    def wide_network_is_full(self, request: Request) -> bool:
        """True when ``request``'s /48 has used its shared budget. Records nothing.

        Right after ``check`` raises, this tells which budget refused: the
        network's own budget is read and charged only while the /48 has room.
        """
        return self._wide_network.retry_after_seconds(client_wide_network_key(request)) is not None

    def check(self, request: Request) -> None:
        """Record an attempt for the client's network and its /48; raise 429 if either is full.

        A full /48 refuses before anything is recorded, so a client refused for
        its neighbours' traffic doesn't use up its own network's budget. The
        network is charged first: one network hammering is refused by its own
        budget before it can spend the /48's, so filling the /48 takes about
        ``wide_max_attempts / max_attempts`` networks at full budget.
        """
        if self.wide_network_is_full(request):
            raise HTTPException(status_code=429, detail=RATE_LIMIT_GENERIC_DETAIL)
        if self._network is not None:
            self._network.check(client_network_key(request))
        self._wide_network.check(client_wide_network_key(request))

    def reset(self) -> None:
        """Forget every recorded attempt in both budgets (test-mode helpers)."""
        if self._network is not None:
            self._network.reset()
        self._wide_network.reset()


def check_user_rate_limit(user_id: uuid.UUID, *limiters: RateLimiter) -> None:
    """Apply each limiter under the caller's user-id bucket (raises 429 when full).

    For authenticated endpoints that spend money or hit external services.
    Keying on ``user_id`` (not IP) is correct for bearer auth: behind a
    carrier NAT or VPN many users share one IP and would share one budget.
    Call it AFTER auth resolves and BEFORE any paid work.

    Pass limiters shortest window first. ``RateLimiter.check`` records an
    attempt as it passes, so when the short window refuses a burst, the
    refusal stops the loop before the longer window is charged: a refused
    burst does not use up the hourly budget.
    """
    key = str(user_id)
    for limiter in limiters:
        limiter.check(key)


def check_with_retry_after(limiter: ClientNetworkLimiter, request: Request) -> None:
    """``limiter.check(request)``, but the 429 carries ``Retry-After`` (same body)."""
    try:
        limiter.check(request)
    except HTTPException as exc:
        retry_after = limiter.retry_after_seconds(request)
        headers = {"Retry-After": str(retry_after)} if retry_after is not None else None
        raise HTTPException(status_code=exc.status_code, detail=exc.detail, headers=headers) from exc


def check_client_network_limit(limiter: ClientNetworkLimiter, request: Request, route: str) -> None:
    """``check_with_retry_after``, and a refusal is logged at WARNING under ``route`` (throttled)."""
    try:
        check_with_retry_after(limiter, request)
    except HTTPException:
        log_limit_refusal(limiter, request, route)
        raise


def make_check_client_network_limit(
    limiter: ClientNetworkLimiter, route: str,
) -> Callable[[Request], Awaitable[None]]:
    """Build a FastAPI dependency that charges ``limiter`` for the caller's network (429 when full).

    For a route a signed-out caller reaches, added with ``dependencies=[Depends(...)]``
    on the route or on ``include_router``. The 429 carries ``Retry-After`` and the
    shared generic detail, and a refusal is logged at WARNING under ``route`` (a
    label, never the request path, which can hold a token), throttled by
    ``limit_refusal_log``.
    """

    async def _check_client_network_limit(request: Request) -> None:
        check_client_network_limit(limiter, request, route)

    return _check_client_network_limit


def make_check_password_reset_limits(
    request_limiter: ClientNetworkLimiter, reset_limiter: ClientNetworkLimiter,
) -> Callable[[Request], Awaitable[None]]:
    """One dependency for fastapi-users' reset router, which mounts both of its routes in one include.

    ``/reset-password`` charges ``reset_limiter``; ``/forgot-password`` (and anything
    else on the router) charges ``request_limiter``. Both go through
    ``make_check_client_network_limit``, so each 429 has Retry-After and is logged.
    """
    check_request = make_check_client_network_limit(request_limiter, "Password reset email")
    check_reset = make_check_client_network_limit(reset_limiter, "Password reset")

    async def _check_password_reset_limits(request: Request) -> None:
        if request.url.path.endswith(PASSWORD_RESET_SUBMIT_PATH_SUFFIX):
            await check_reset(request)
        else:
            await check_request(request)

    return _check_password_reset_limits


# ---------------------------------------------------------------------------
# PII-safe email domain extractor
# ---------------------------------------------------------------------------

def email_domain_from_request(request: Request) -> str | None:
    """Best-effort read of the submitted email domain from a login request.

    Pulled from ``request.state.login_email`` if a higher layer (e.g. an
    upstream dependency) chose to stash it there. Returns ``None`` when
    nothing is available — we never parse the body here, because the
    dependency runs before FastAPI binds the route's body parameters and
    consuming the stream would leave the route handler with an empty body.

    Never returns the full email — only the domain — so this stays PII-safe.
    """
    raw = getattr(request.state, "login_email", None)
    if not isinstance(raw, str) or "@" not in raw:
        return None
    return raw.split("@", 1)[-1].lower() or None


# ---------------------------------------------------------------------------
# Type aliases for factory parameters
# ---------------------------------------------------------------------------

# Lazy provider so callers can dynamically swap their secret-key value
# (e.g. ``patch.object(settings, "turnstile_secret_key", "...")`` in tests).
SecretKeyProvider = Callable[[], str]

# (db, email) -> User-like row or None. Returning Any means the shared
# module doesn't depend on any app's User model — it just reads
# ``locked_until`` off the result.
UserLookup = Callable[[AsyncSession, str], Awaitable[Any]]


# ---------------------------------------------------------------------------
# Turnstile factory
# ---------------------------------------------------------------------------

def make_require_turnstile(
    secret_key_provider: SecretKeyProvider,
    *,
    verify: Callable[..., Awaitable[tuple[bool, list[str]]]] = verify_turnstile_token,
    expected_action: str | None = None,
    expected_hostnames: frozenset[str] | None = None,
) -> Callable[[Request], Awaitable[None]]:
    """Build a FastAPI dependency that enforces Turnstile CAPTCHA.

    The returned dependency is a no-op when ``secret_key_provider()`` is
    empty (dev / CI mode), matching MyBookkeeper's pre-PR-M6 behaviour.

    ``expected_action`` / ``expected_hostnames`` optionally bind accepted tokens
    to a specific widget action and site hostname (default None: not checked).
    """
    binding: dict[str, object] = {}
    if expected_action is not None:
        binding["expected_action"] = expected_action
    if expected_hostnames is not None:
        binding["expected_hostnames"] = expected_hostnames

    async def _require_turnstile(request: Request) -> None:
        secret_key = secret_key_provider()
        if not secret_key:
            return
        token = request.headers.get("X-Turnstile-Token", "")
        if not token:
            raise HTTPException(status_code=400, detail="Captcha token required")
        success, error_codes = await verify(
            token,
            get_client_ip(request),
            secret_key=secret_key,
            **binding,
        )
        if not success:
            # Config bug — alert ops, don't blame the user.
            if any(c in error_codes for c in ("invalid-input-secret", "missing-input-secret")):
                logger.error("Turnstile misconfigured: %s", error_codes)
                raise HTTPException(status_code=503, detail="captcha_service_misconfigured")
            # Cloudflare unreachable: neither the user nor the config is at fault.
            if TURNSTILE_PROVIDER_UNAVAILABLE_CODE in error_codes:
                raise HTTPException(status_code=503, detail="captcha_service_unavailable")
            # User-recoverable: token reused or expired.
            if "timeout-or-duplicate" in error_codes:
                raise HTTPException(status_code=400, detail="captcha_expired_please_retry")
            raise HTTPException(status_code=400, detail="captcha_verification_failed")

    return _require_turnstile


# ---------------------------------------------------------------------------
# Per-IP login throttle factory (with auth-event audit on block)
# ---------------------------------------------------------------------------

def make_check_login_ip_limit(
    limiter: ClientNetworkLimiter | RateLimiter,
    *,
    log_event: Callable[..., Awaitable[None]] = log_auth_event,
    extra_metadata: Mapping[str, str] | None = None,
) -> Callable[[Request, AsyncSession], Awaitable[None]]:
    """Build the per-IP login dependency that audits every block.

    The returned dependency charges the caller's network
    (``client_network_key``: the IPv4 address or IPv6 /64), and with a
    ``ClientNetworkLimiter`` the /48 around it too, and on block writes a
    ``LOGIN_BLOCKED_RATE_LIMIT`` row to ``auth_events`` (via ``log_event``)
    before re-raising the 429. The row names the exact address (``ip``), the
    network it was counted under (``network``) and, when the /48's shared
    budget refused it, that /48 (``wide_network``). This means SOC / admin
    tooling can spot credential-stuffing patterns, including rotation across
    /64s.

    The 429 body is the shared ``RATE_LIMIT_GENERIC_DETAIL`` — identical
    to the account-lockout body, so a caller cannot infer which gate
    fired.

    A plain ``RateLimiter`` is charged per network only; apps pass a
    ``ClientNetworkLimiter`` so the /48 around it is capped too.
    """

    def _charge(request: Request) -> None:
        if isinstance(limiter, ClientNetworkLimiter):
            limiter.check(request)
        else:
            limiter.check(client_network_key(request))

    async def _check_login_ip_limit(
        request: Request,
        db: AsyncSession,
    ) -> None:
        try:
            _charge(request)
        except HTTPException:
            # The exact address, and the network it was counted under.
            metadata: dict[str, str] = {
                "ip": get_client_ip(request),
                "network": client_network_key(request),
                **(extra_metadata or {}),
            }
            if isinstance(limiter, ClientNetworkLimiter) and limiter.wide_network_is_full(request):
                metadata["wide_network"] = client_wide_network_key(request)
            domain = email_domain_from_request(request)
            if domain is not None:
                metadata["email_domain"] = domain
            await log_event(
                db,
                event_type=AuthEventType.LOGIN_BLOCKED_RATE_LIMIT,
                user_id=None,
                request=request,
                succeeded=False,
                metadata=metadata,
            )
            await db.commit()
            raise

    return _check_login_ip_limit


# ---------------------------------------------------------------------------
# Account-lockout factory (early-reject before password check)
# ---------------------------------------------------------------------------

async def _named_account(user_lookup: UserLookup, db: AsyncSession, email: str) -> Any | None:
    """The account a login names. An address the database can't even be asked about is
    nobody's, and the login itself refuses and records it."""
    return await user_lookup(db, email) if is_storable_text(email) else None


async def _refuse_if_locked(user: Any, db: AsyncSession, request: Request) -> None:
    """Record ``LOGIN_BLOCKED_LOCKED`` and raise 429 if ``user`` is locked right now.

    The 429 is byte-identical to the per-IP and registration gates, so callers
    can't tell which one fired. The row has to be saved here, because the raise
    ends the request before anything else would commit it.
    """
    locked_until = getattr(user, "locked_until", None)
    if locked_until and locked_until > datetime.now(tz=timezone.utc):
        await log_auth_event(
            db,
            event_type=AuthEventType.LOGIN_BLOCKED_LOCKED,
            user_id=user.id,
            request=request,
            succeeded=False,
        )
        await db.commit()
        raise HTTPException(status_code=429, detail=RATE_LIMIT_GENERIC_DETAIL)


def make_check_account_not_locked(
    user_lookup: UserLookup,
) -> Callable[[OAuth2PasswordRequestForm, AsyncSession, Request], Awaitable[None]]:
    """Build the account-lockout check for logins that send the OAuth2 form.

    Runs BEFORE the password check so a locked account is rejected
    without revealing password correctness, and without further
    incrementing the failure counter (the counter is only incremented
    inside ``UserManager.authenticate`` on a real password failure).

    ``user_lookup`` is the app's own repository function — typically
    ``user_repo.get_by_email_ci`` — passed in to avoid coupling this
    module to any app's User model.
    """

    async def _check_account_not_locked(
        credentials: OAuth2PasswordRequestForm,
        db: AsyncSession,
        request: Request,
    ) -> None:
        user = await _named_account(user_lookup, db, credentials.username)
        if user is None:
            # Unknown email — let the normal auth flow handle it (timing-safe).
            return
        await _refuse_if_locked(user, db, request)

    return _check_account_not_locked


async def _login_email_from_body(request: Request) -> str | None:
    """Read ``email`` out of a JSON login body, or ``None`` if there isn't one.

    A dependency runs before FastAPI validates the route's body, so it sees whatever
    the client sent: no body, a truncated upload, a JSON scalar, or ``{"email": 7}``.
    None of those names an account, and the route's own validation owes the caller a
    422. Letting the parse raise here would turn that 422 into a 500.

    Only a body FastAPI itself parses as JSON is read, so a login sent as
    ``text/plain`` (which the route answers with a 422) never reaches the parser.

    Starlette caches the body on the request, so the route can still read it.
    """
    if not is_json_content_type(request.headers.get("content-type"), strict=True):
        return None
    try:
        body = await request.json()
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None
    if not isinstance(body, dict):
        return None
    email = body.get("email")
    return email if isinstance(email, str) and email else None


def make_check_json_login_not_locked(
    user_lookup: UserLookup,
) -> Callable[[Request, AsyncSession], Awaitable[None]]:
    """Build the lockout check for logins that send JSON instead of the OAuth2 form."""

    async def _check(request: Request, db: AsyncSession) -> None:
        email = await _login_email_from_body(request)
        if email is None:
            return
        user = await _named_account(user_lookup, db, email)
        if user is None:
            return
        await _refuse_if_locked(user, db, request)

    return _check
