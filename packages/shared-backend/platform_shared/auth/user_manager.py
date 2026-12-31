"""Shared :class:`PlatformBaseUserManager` for fastapi-users-based apps.

Apps subclass this to inherit the lockout-aware password authentication,
TOTP gating on the standard JWT login path, and HIBP password validation
without re-implementing them per-app. App-specific concerns (e.g.
seeding an organization on registration, sending app-specific emails,
logging events with app-specific metadata) stay in the subclass.

A hook writes to the database only inside ``self.unit_of_work()``. ``get_db`` never
commits, so a row added or flushed on ``self.user_db.session`` is dropped when the
request ends (a conformance test checks).

Subclasses MUST set the following class attributes (typically pulled
from the app's ``settings``):

  * ``reset_password_token_secret``
  * ``verification_token_secret``
  * ``lockout_threshold`` — defaults to 5
  * ``lockout_autoreset_hours`` — defaults to 24
  * ``hibp_enabled`` — defaults to True
  * ``min_password_length`` — defaults to 12
  * ``seed_admin_email`` — defaults to "" (no reservation). Multi-user
    apps that seed a platform admin at boot set this to
    ``settings.seed_admin_email`` so the address can never be claimed
    through public registration (see
    ``platform_shared.services.seed_admin_service``).

Subclasses MUST override:

  * ``on_after_register`` — for app-specific seed data + verification dispatch
  * ``on_after_request_verify`` — to actually deliver the verification email
  * ``send_password_reset_email`` — to deliver the reset email

Subclasses MAY override:

  * ``on_password_reset_email_sent`` / ``on_password_reset_email_failed`` — e.g. to
    log PASSWORD_RESET_REQUEST (both run in the background, after the response)
  * ``on_after_reset_password`` — e.g. to log PASSWORD_RESET_SUCCESS. It must not
    turn 2FA off: a reset only proves control of the mailbox.
  * ``on_after_verify`` — e.g. to log EMAIL_VERIFY_SUCCESS

A password reset lifts the failed-login lockout for an account without 2FA only
(``account_lockout.password_reset_lockout_update``).

The shared ``authenticate`` enforces account-level lockout, blocks
unverified users (so a token cannot be issued via the standard
``/auth/jwt/login`` route), and blocks TOTP-enabled users (so they're
forced through the dedicated ``/auth/totp/login`` route).
``authenticate_password`` is the password-only escape hatch the TOTP
login endpoint uses to bypass the TOTP gate (it still enforces lockout).
"""
from __future__ import annotations

import logging
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any, Generic, Optional, TypeVar, Union

from fastapi import Request
from fastapi.security import OAuth2PasswordRequestForm
from fastapi_users.db import BaseUserDatabase
from fastapi_users.password import PasswordHelperProtocol
from fastapi_users import (
    BaseUserManager,
    InvalidPasswordException,
    UUIDIDMixin,
    exceptions,
    models,
    schemas,
)
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.auth.password_helper import PlatformPasswordHelper
from platform_shared.auth.session_invalidation import session_cutoff_now
from platform_shared.core.auth_events import AuthEventType
from platform_shared.core.storable_text import is_storable_text
from platform_shared.core.tracked_task import spawn_tracked
from platform_shared.db.session import release_connection, unit_of_work_on_same_database
from platform_shared.repositories import user_repo
from platform_shared.services.account_guard_service import AccountGuardService
from platform_shared.services.account_lockout import password_reset_lockout_update
from platform_shared.services.email_send_error import EmailSendError
from platform_shared.services.email_service import EmailNotConfiguredError
from platform_shared.services.guard_outcome import GuardOutcome
from platform_shared.services.hibp_service import HIBPCheckError, is_password_pwned
from platform_shared.services.seed_admin_service import is_reserved_seed_email

logger = logging.getLogger(__name__)


UP = TypeVar("UP")


class PlatformBaseUserManager(
    UUIDIDMixin, BaseUserManager[UP, uuid.UUID], Generic[UP],
):
    """fastapi-users base with lockout, TOTP gate, and HIBP validation."""

    # Subclasses override (defaults are sane fallbacks for tests).
    lockout_threshold: int = 5
    lockout_autoreset_hours: int = 24
    hibp_enabled: bool = True
    min_password_length: int = 12
    seed_admin_email: str = ""
    # True while reset_password runs, so _update can tell a reset from other changes.
    _resetting_password: bool = False

    def __init__(
        self, user_db: BaseUserDatabase[UP, uuid.UUID], password_helper: PasswordHelperProtocol | None = None,
    ) -> None:
        super().__init__(user_db, password_helper or PlatformPasswordHelper())

    async def get_by_email(self, user_email: str) -> UP:
        """An address the database can't even be asked about is nobody's."""
        if not is_storable_text(user_email):
            raise exceptions.UserNotExists()
        return await super().get_by_email(user_email)

    async def create(
        self,
        user_create: schemas.UC,
        safe: bool = False,
        request: Optional[Request] = None,
    ) -> models.UP:
        """Store the address in lowercase, and refuse the seeded platform-admin's.

        Sign-in looks an address up without regard to case, while the unique index
        compares it exactly: two sign-ups at once with different capitals would leave
        two accounts, and neither could sign in. In lowercase the index refuses the
        second, which then gets the answer any taken address gets.

        With open registration, whoever registers ``SEED_ADMIN_EMAIL``
        first would otherwise own the row the boot-time seed matches by
        email. The seed itself refuses to promote a non-seed-owned row
        (hash check), but reserving the address here closes the squat
        window entirely. Raises the same ``UserAlreadyExists`` the parent
        raises for a taken email — indistinguishable, no enumeration
        signal.
        """
        if is_reserved_seed_email(
            getattr(user_create, "email", ""), self.seed_admin_email,
        ):
            raise exceptions.UserAlreadyExists()
        lowercased = user_create.model_copy(update={"email": user_create.email.lower()})
        try:
            return await super().create(lowercased, safe=safe, request=request)
        except IntegrityError as exc:
            if not user_repo.is_email_taken_error(exc, user_model=self.user_db.user_table):
                raise
            await self.user_db.session.rollback()
            raise exceptions.UserAlreadyExists() from exc

    @asynccontextmanager
    async def unit_of_work(self) -> AsyncIterator[AsyncSession]:
        """The transaction a hook writes in, committed when the block ends.

        The request's connection goes back to the pool first, so a hook never holds
        two. Not for a background task, which outlives the request's session.
        """
        session = self.user_db.session
        await release_connection(session)
        async with unit_of_work_on_same_database(session) as db:
            yield db

    @property
    def account_guard(self) -> AccountGuardService:
        """Lockout and audit writes, in transactions separate from the request's session."""
        session = self.user_db.session
        return AccountGuardService(
            user_model=self.user_db.user_table,
            unit_of_work_factory=lambda: unit_of_work_on_same_database(session),
            lockout_threshold=self.lockout_threshold,
            lockout_autoreset_hours=self.lockout_autoreset_hours,
        )

    async def authenticate(
        self, credentials: OAuth2PasswordRequestForm,
    ) -> Optional[models.UP]:
        """Authenticate a user with account-level lockout enforcement.

        Replaces the fastapi-users authenticate(), which knows no lockout and writes an
        upgraded hash without locking the row:
        1. Look up the user by email; unknown email → log LOGIN_FAILURE
           with PII-safe metadata (domain only) and return None.
        2. Check the password, inside the lockout flow in :meth:`_check_password`.
        3. Block unverified users (LOGIN_BLOCKED_UNVERIFIED).
        4. Block TOTP-enabled users — they must use /auth/totp/login.
        5. Log LOGIN_SUCCESS for the standard JWT path only.
        """
        guard = self.account_guard
        try:
            user = await self.get_by_email(credentials.username)
        except exceptions.UserNotExists:
            # Unknown email — mimic fastapi-users' timing mitigation.
            await self._refuse_unknown_email(credentials, request=None)
            return None

        result = await self._check_password(user, credentials, request=None)
        if result is None:
            return None

        # Block unverified users from the standard JWT login.
        # Defense-in-depth alongside `current_active_user(verified=True)`.
        if not result.is_verified:
            await guard.record_event(AuthEventType.LOGIN_BLOCKED_UNVERIFIED, user_id=result.id, succeeded=False)
            return None

        # Block TOTP-enabled users — they must use /auth/totp/login,
        # which calls authenticate_password() to bypass this gate.
        if getattr(result, "totp_enabled", False):
            return None

        await guard.record_event(AuthEventType.LOGIN_SUCCESS, user_id=result.id, succeeded=True)
        return result

    async def authenticate_password(
        self,
        credentials: OAuth2PasswordRequestForm,
        request: Optional[Request] = None,
    ) -> Optional[models.UP]:
        """Password-only authenticate (no TOTP gate, no verified gate).

        Used by the unified ``/auth/totp/login`` endpoint, which performs
        TOTP validation + verified-user check itself after this returns.
        Runs the same lockout flow as the standard login, so the 2FA login path
        enjoys the same brute-force protection. Returns with the request's
        connection released, ready for the 2FA service to take its own.

        Every refusal has already been recorded when this returns ``None``. Pass
        ``request`` so that row captures ``ip_address`` and ``user_agent``.

        Calling this from anywhere else bypasses 2FA — don't.
        """
        try:
            user = await self.get_by_email(credentials.username)
        except exceptions.UserNotExists:
            await self._refuse_unknown_email(credentials, request=request)
            return None
        return await self._check_password(user, credentials, request=request)

    async def _refuse_unknown_email(
        self,
        credentials: OAuth2PasswordRequestForm,
        *,
        request: Optional[Request],
    ) -> None:
        """Hash anyway so timing can't reveal the email is unknown, and record it by domain only."""
        self.password_helper.hash(credentials.password)
        await release_connection(self.user_db.session)
        email_domain = (
            credentials.username.split("@", 1)[-1]
            if "@" in credentials.username and is_storable_text(credentials.username)
            else ""
        )
        await self.account_guard.record_event(
            AuthEventType.LOGIN_FAILURE,
            user_id=None,
            request=request,
            succeeded=False,
            metadata={"email_domain": email_domain, "reason": "unknown_email"},
        )

    async def _check_password(
        self,
        user: models.UP,
        credentials: OAuth2PasswordRequestForm,
        *,
        request: Optional[Request],
    ) -> Optional[models.UP]:
        """Lock check → stale reset → password check → count or clear.

        Checks the password here rather than through the parent's ``authenticate``, which
        writes an upgraded hash without looking at the row: a reset that landed during
        the check would be undone. The guard decides with the row locked.
        """
        guard = self.account_guard
        await release_connection(self.user_db.session)
        if await guard.begin_attempt(user.id, request=request) is GuardOutcome.LOCKED:
            logger.info("Login rejected for locked account user_id=%s", user.id)
            return None

        correct, upgraded_hash = self.password_helper.verify_and_update(
            credentials.password, user.hashed_password,  # type: ignore[attr-defined]
        )
        outcome = await guard.record_password_attempt(
            user.id,
            correct=correct,
            finishes_login=True,
            checked_user=user,
            upgraded_hash=upgraded_hash,
            request=request,
        )
        return user if outcome is GuardOutcome.ALLOWED else None

    async def send_password_reset_email(self, email: str, token: str) -> None:
        """Deliver the reset email. Every app overrides this (a conformance test checks)."""
        raise NotImplementedError

    async def on_password_reset_email_sent(
        self, user_id: uuid.UUID, request: Request | None = None,
    ) -> None:
        """Hook run in the background after the reset email was sent. Default: nothing."""

    async def on_password_reset_email_failed(
        self, user_id: uuid.UUID, failure_kind: str, request: Request | None = None,
    ) -> None:
        """Hook run in the background after the reset email could not be sent. Default: nothing."""

    async def on_after_forgot_password(
        self, user: UP, token: str, request: Request | None = None,
    ) -> None:
        """Send the reset email after the response, so the response cannot tell accounts apart.

        The forgot-password route answers 202 for an unknown address at once. If
        the known-address path waited for SMTP (or surfaced its failure), timing
        or a 5xx would show whether an account exists. The send runs as a
        tracked background task instead; a failure is logged at ERROR with the
        user id only, never the address.
        """
        user_id: uuid.UUID = user.id  # type: ignore[attr-defined]
        email: str = user.email  # type: ignore[attr-defined]
        spawn_tracked(
            self._deliver_password_reset(user_id, email, token, request),
            name=f"password-reset-email:{user_id}",
        )

    async def _deliver_password_reset(
        self, user_id: uuid.UUID, email: str, token: str, request: Request | None,
    ) -> None:
        try:
            await self.send_password_reset_email(email, token)
        except (EmailSendError, EmailNotConfiguredError) as exc:
            kind = exc.kind if isinstance(exc, EmailSendError) else "not_configured"
            logger.error(
                "Password reset email failed for user_id=%s kind=%s smtp_code=%s",
                user_id, kind, getattr(exc, "smtp_code", None),
            )
            await self.on_password_reset_email_failed(user_id, kind, request)
            return
        await self.on_password_reset_email_sent(user_id, request)

    async def reset_password(
        self, token: str, password: str, request: Request | None = None,
    ) -> UP:
        self._resetting_password = True
        try:
            return await super().reset_password(token, password, request)
        finally:
            self._resetting_password = False

    async def _update(self, user: UP, update_dict: dict[str, Any]) -> UP:
        """End every existing session when the password changes.

        Here rather than in ``on_after_reset_password``, which subclasses override
        without calling ``super()``. Password reset passes through this method.

        The cutoff is taken after validating and hashing, which can take seconds, and
        with the row locked until the change is saved. A login with the old password is
        accepted under the same lock, so it is either older than the cutoff or refused.

        A reset also writes what it lifts of the lockout, decided by the locked row's 2FA.
        """
        password = update_dict.get("password")
        if password is None:
            return await super()._update(user, update_dict)
        await self.validate_password(password, user)
        hashed_password = self.password_helper.hash(password)
        others = {field: value for field, value in update_dict.items() if field != "password"}
        locked = await user_repo.lock_by_id(
            self.user_db.session, user.id, user_model=self.user_db.user_table,  # type: ignore[attr-defined]
        )
        if locked is None:
            raise exceptions.UserNotExists()
        lifted = password_reset_lockout_update(locked) if self._resetting_password else {}
        return await super()._update(
            user,
            {**others, **lifted, "hashed_password": hashed_password, "auth_valid_after": session_cutoff_now()},
        )

    async def validate_password(
        self, password: str, user: Union[schemas.UC, models.UP],
    ) -> None:
        """Validate password length + HIBP breach status.

        Fails open on HIBP outage with a WARNING log so registrations and
        password resets aren't blocked by an unrelated third-party outage.
        Subclasses can override for app-specific rules; call ``super()``
        first to keep the length + HIBP checks.
        """
        if len(password) < self.min_password_length:
            raise InvalidPasswordException(
                reason=(
                    f"Password must be at least {self.min_password_length} characters."
                ),
            )

        if self.hibp_enabled:
            try:
                if await is_password_pwned(password):
                    raise InvalidPasswordException(
                        reason=(
                            "This password has appeared in a known data breach. "
                            "Please pick a different one. "
                            "(We checked anonymously — your password never left our server in plaintext.)"
                        ),
                    )
            except HIBPCheckError:
                # Fail-open: a HIBP outage must not block registrations or
                # password resets. The narrow window where a breached password
                # slips through is the deliberate tradeoff vs no signups
                # whenever HIBP is down.
                logger.warning(
                    "HIBP check failed; accepting password without breach check",
                    exc_info=True,
                )
