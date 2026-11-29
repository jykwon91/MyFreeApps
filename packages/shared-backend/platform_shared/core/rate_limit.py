"""In-memory rate limiter and login-throttle factories.

Two layers live here:

1. ``RateLimiter`` — a pure token-bucket implementation (no settings, no DB,
   no logger). The 429 it raises uses the shared ``RATE_LIMIT_GENERIC_DETAIL``
   so per-IP, account-lockout, and registration-rate gates all return a
   byte-identical response body. Any divergence would let an attacker
   probe whether a target account is currently locked.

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
import math
import time
import threading
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Awaitable, Callable, Mapping, Optional

from fastapi import HTTPException, Request
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.core.auth_events import AuthEventType
from platform_shared.core.auth_messages import RATE_LIMIT_GENERIC_DETAIL
from platform_shared.core.client_network import client_network_key
from platform_shared.core.json_content_type import is_json_content_type
from platform_shared.core.request_utils import get_client_ip
from platform_shared.services.auth_event_service import log_auth_event
from platform_shared.services.turnstile_service import (
    TURNSTILE_PROVIDER_UNAVAILABLE_CODE,
    verify_turnstile_token,
)

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# RateLimiter — pure token bucket, no app-specific deps
# ---------------------------------------------------------------------------

@dataclass(slots=True)
class _BucketConfig:
    max_attempts: int
    window_seconds: int


@dataclass
class _Bucket:
    timestamps: list[float] = field(default_factory=list)


class RateLimiter:
    """Per-key sliding-window rate limiter.

    Usage::

        limiter = RateLimiter(max_attempts=10, window_seconds=300)
        limiter.check(client_network_key(request))  # raises HTTPException(429) on over-limit

    The 429 ``detail`` is intentionally generic
    (``RATE_LIMIT_GENERIC_DETAIL``) so callers cannot distinguish which
    gate fired.
    """

    def __init__(self, max_attempts: int, window_seconds: int) -> None:
        self._config = _BucketConfig(max_attempts, window_seconds)
        self._buckets: dict[str, _Bucket] = {}
        self._lock = threading.Lock()

    def _cleanup_bucket(self, bucket: _Bucket, now: float) -> None:
        cutoff = now - self._config.window_seconds
        bucket.timestamps = [t for t in bucket.timestamps if t > cutoff]

    def retry_after_seconds(self, key: str) -> Optional[int]:
        """Seconds until ``key`` may try again, or None when it isn't limited.

        Read-only: records nothing. Lets a caller send ``Retry-After`` on its
        429, or refuse a request up front while a key is limited.
        """
        now = time.monotonic()
        with self._lock:
            bucket = self._buckets.get(key)
            if bucket is None:
                return None
            self._cleanup_bucket(bucket, now)
            if len(bucket.timestamps) < self._config.max_attempts:
                return None
            oldest = bucket.timestamps[-self._config.max_attempts]
            return max(1, math.ceil(oldest + self._config.window_seconds - now))

    def reset(self) -> None:
        """Forget every recorded attempt, for every key.

        For test-mode helpers: an E2E run sends every request from one IP,
        so specs would otherwise spend each other's sign-in allowance.
        """
        with self._lock:
            self._buckets.clear()

    def check(self, key: str) -> None:
        """Record an attempt and raise 429 if over limit."""
        now = time.monotonic()
        with self._lock:
            bucket = self._buckets.get(key)
            if bucket is None:
                bucket = _Bucket()
                self._buckets[key] = bucket
            self._cleanup_bucket(bucket, now)
            if len(bucket.timestamps) >= self._config.max_attempts:
                raise HTTPException(
                    status_code=429,
                    detail=RATE_LIMIT_GENERIC_DETAIL,
                )
            bucket.timestamps.append(now)

            # Periodic cleanup of stale keys to bound memory.
            if len(self._buckets) > 100:
                stale_keys = [
                    k for k, b in self._buckets.items()
                    if not b.timestamps or b.timestamps[-1] < now - self._config.window_seconds
                ]
                for k in stale_keys:
                    del self._buckets[k]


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


# ---------------------------------------------------------------------------
# PII-safe email domain extractor
# ---------------------------------------------------------------------------

def email_domain_from_request(request: Request) -> Optional[str]:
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
    limiter: RateLimiter,
    *,
    log_event: Callable[..., Awaitable[None]] = log_auth_event,
    extra_metadata: Mapping[str, str] | None = None,
) -> Callable[[Request, AsyncSession], Awaitable[None]]:
    """Build the per-IP login dependency that audits every block.

    The returned dependency charges the caller's network
    (``client_network_key``: the IPv4 address or IPv6 /64) to
    ``limiter``, and on block writes a ``LOGIN_BLOCKED_RATE_LIMIT`` row to
    ``auth_events`` (via ``log_event``) before re-raising the 429. This
    means SOC / admin tooling can spot credential-stuffing patterns.

    The 429 body is the shared ``RATE_LIMIT_GENERIC_DETAIL`` — identical
    to the account-lockout body, so a caller cannot infer which gate
    fired.
    """

    async def _check_login_ip_limit(
        request: Request,
        db: AsyncSession,
    ) -> None:
        try:
            limiter.check(client_network_key(request))
        except HTTPException:
            # The audit row names the exact address, not the network it was counted under.
            metadata: dict[str, str] = {"ip": get_client_ip(request), **(extra_metadata or {})}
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
        user = await user_lookup(db, credentials.username)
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
        user = await user_lookup(db, email)
        if user is None:
            return
        await _refuse_if_locked(user, db, request)

    return _check
