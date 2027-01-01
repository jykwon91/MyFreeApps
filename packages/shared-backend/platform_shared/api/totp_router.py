"""Shared ``/auth/totp`` routes: enrollment, status and login.

Three enrollment endpoints (require an authenticated user):
    POST /auth/totp/setup    — start enrollment, return secret + URI. Requires the
                               password, or a stolen token could turn 2FA on and
                               lock the owner out.
    POST /auth/totp/verify   — confirm with first 6-digit code, flips totp_enabled=True.
                               Wrong codes count toward the lockout too: an enrollment
                               left unfinished stays open, and a stolen token could
                               otherwise guess its code without limit.
    POST /auth/totp/disable  — disable 2FA, requires a current TOTP code or a recovery
                               code (not just a password).
                               Wrong codes count toward the same lockout as login,
                               or a stolen token could guess them here without limit.

Turning 2FA off emails the account owner, in the background.

Turning 2FA on or off signs out every other browser and phone. The caller stays
signed in: the response carries a new ``access_token`` for the client to use from
then on, and a phone's refresh session is kept (see ``TotpAccountService``).

One status probe (auth required, used by the Settings page):
    GET  /auth/totp/status

One login endpoint (anonymous — replaces the standard fastapi-users JWT login
for users with TOTP enabled):
    POST /auth/totp/login

The login endpoint accepts ``{email, password, totp_code?}``. If the user has
2FA enabled and no code is provided, it returns ``{"detail": "totp_required"}``
with HTTP 200 — the frontend pivots on that exact string to show the TOTP
challenge step. The standard ``/auth/jwt/login`` route still exists and issues
tokens for users without 2FA.

Every write happens in a service's own transaction, and no route holds a connection
while waiting for one: that lets a burst of requests use up the pool.
"""
from collections.abc import AsyncIterator, Awaitable, Callable, Sequence

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.params import Depends as DependsParam
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.auth.bearer_token import bearer_token
from platform_shared.auth.jwt_backend import IatJWTStrategy
from platform_shared.auth.refuse_as_locked import refuse_as_locked
from platform_shared.auth.refuse_as_signed_out import refuse_as_signed_out
from platform_shared.auth.released_current_user import released_current_user
from platform_shared.auth.require_current_password import require_current_password
from platform_shared.auth.totp_route_service import TotpRouteService
from platform_shared.auth.totp_route_user import TotpRouteUser
from platform_shared.auth.user_manager import PlatformBaseUserManager
from platform_shared.auth.verified_login import verify_login
from platform_shared.core.auth_events import AuthEventType
from platform_shared.core.settings import BaseAppSettings
from platform_shared.core.tracked_task import spawn_tracked
from platform_shared.schemas.totp.totp_disable_request import TotpDisableRequest
from platform_shared.schemas.totp.totp_disable_response import TotpDisableResponse
from platform_shared.schemas.totp.totp_login_request import TotpLoginRequest
from platform_shared.schemas.totp.totp_login_response import TotpLoginResponse
from platform_shared.schemas.totp.totp_setup_request import TotpSetupRequest
from platform_shared.schemas.totp.totp_setup_response import TotpSetupResponse
from platform_shared.schemas.totp.totp_status_response import TotpStatusResponse
from platform_shared.schemas.totp.totp_verify_request import TotpVerifyRequest
from platform_shared.schemas.totp.totp_verify_response import TotpVerifyResponse
from platform_shared.services.email_templates import Branding
from platform_shared.services.guard_outcome import GuardOutcome
from platform_shared.services.session_ended_error import SessionEndedError
from platform_shared.services.totp_account_locked_error import TotpAccountLockedError
from platform_shared.services.totp_already_enabled_error import TotpAlreadyEnabledError
from platform_shared.services.totp_disabled_email import send_totp_disabled_email
from platform_shared.services.totp_setup_not_started_error import TotpSetupNotStartedError
from platform_shared.services.totp_service import (
    DEFAULT_TOTP_ALGORITHM,
    TOTP_DIGITS,
    TOTP_PERIOD_SECONDS,
)


def build_totp_router(
    *,
    current_active_user: Callable[..., Awaitable[TotpRouteUser]],
    get_user_manager: Callable[..., AsyncIterator[PlatformBaseUserManager]],
    get_db: Callable[..., AsyncIterator[AsyncSession]],
    get_jwt_strategy: Callable[[], IatJWTStrategy],
    totp_service: TotpRouteService,
    login_dependencies: Sequence[DependsParam],
    email_settings: BaseAppSettings,
    email_branding: Branding,
) -> APIRouter:
    """Build the ``/auth/totp`` router.

    Args:
        current_active_user: The app's fastapi-users ``current_active_user``.
        get_user_manager: The app's user manager dependency.
        get_db: The app's ``get_db`` dependency.
        get_jwt_strategy: The app's strategy factory. Issues the login token, and
            the caller's new token after turning 2FA on or off.
        totp_service: The app's TOTP service module. Its functions are looked
            up on each request.
        login_dependencies: The app's rate limit and lockout checks for login.
        email_settings: The app's settings, for the email sent when 2FA is
            turned off.
        email_branding: The app's brand for that email.
    """
    router = APIRouter(prefix="/auth/totp", tags=["auth"])
    released_user = released_current_user(current_active_user, get_db)

    @router.post("/setup", response_model=TotpSetupResponse)
    async def setup_totp(
        body: TotpSetupRequest,
        request: Request,
        user: TotpRouteUser = Depends(released_user),
        user_manager: PlatformBaseUserManager = Depends(get_user_manager),
    ) -> TotpSetupResponse:
        """Begin enrollment.

        Doesn't flip ``totp_enabled`` or issue recovery codes. Those wait for
        ``/verify``, so the user never walks away with codes for an enrollment
        that doesn't work.
        """
        if user.totp_enabled:
            raise HTTPException(400, "2FA is already enabled")
        await require_current_password(
            password=body.password, user=user, user_manager=user_manager, request=request,
        )
        try:
            secret, uri = await totp_service.setup_totp(user.id)
        except TotpAlreadyEnabledError as exc:
            raise HTTPException(400, "2FA is already enabled") from exc
        except TotpAccountLockedError:
            await user_manager.account_guard.record_event(
                AuthEventType.LOGIN_BLOCKED_LOCKED, user_id=user.id, request=request, succeeded=False,
            )
            refuse_as_locked()
        await user_manager.account_guard.record_success(user.id, events=(), request=request)
        return TotpSetupResponse(
            secret=secret,
            provisioning_uri=uri,
            algorithm=DEFAULT_TOTP_ALGORITHM,
            digits=TOTP_DIGITS,
            period=TOTP_PERIOD_SECONDS,
        )

    @router.post("/verify", response_model=TotpVerifyResponse)
    async def verify_totp(
        body: TotpVerifyRequest,
        request: Request,
        user: TotpRouteUser = Depends(released_user),
        user_manager: PlatformBaseUserManager = Depends(get_user_manager),
        token: str = Depends(bearer_token),
    ) -> TotpVerifyResponse:
        """Confirm enrollment. Recovery codes are returned here, exactly once."""
        if user.totp_enabled:
            raise HTTPException(400, "2FA is already enabled")
        guard = user_manager.account_guard
        if await guard.begin_attempt(user.id, request=request) is GuardOutcome.LOCKED:
            refuse_as_locked()

        strategy = get_jwt_strategy()
        try:
            cutoff, recovery_codes = await totp_service.confirm_totp(
                user.id, body.code, checked_user=user, keep_session_id=strategy.session_id_of(token),
            )
        except SessionEndedError:
            refuse_as_signed_out()
        except TotpSetupNotStartedError as exc:
            raise HTTPException(400, "No 2FA setup in progress. Cancel and start again.") from exc
        if cutoff is None:
            outcome = await guard.record_code_attempt(
                user.id, valid=False, expect_totp_enabled=False, request=request,
            )
            if outcome is GuardOutcome.LOCKED:
                refuse_as_locked()
            # A double press: the first request turned it on, so this isn't a guess.
            if outcome is GuardOutcome.STATE_CHANGED:
                raise HTTPException(400, "2FA is already enabled")
            raise HTTPException(400, "Invalid verification code")
        await guard.record_success(user.id, events=(AuthEventType.TOTP_ENABLED,), request=request)
        return TotpVerifyResponse(
            verified=True,
            recovery_codes=recovery_codes,
            access_token=await strategy.reissue(user, token, cutoff=cutoff),
        )

    @router.post("/disable", response_model=TotpDisableResponse)
    async def disable_totp(
        body: TotpDisableRequest,
        request: Request,
        user: TotpRouteUser = Depends(released_user),
        user_manager: PlatformBaseUserManager = Depends(get_user_manager),
        token: str = Depends(bearer_token),
    ) -> TotpDisableResponse:
        """Disable 2FA after verifying a current code or a recovery code."""
        if not user.totp_enabled:
            raise HTTPException(400, "2FA is not enabled")
        guard = user_manager.account_guard
        if await guard.begin_attempt(user.id, request=request) is GuardOutcome.LOCKED:
            refuse_as_locked()

        strategy = get_jwt_strategy()
        try:
            cutoff = await totp_service.disable_totp(
                user.id, body.code, checked_user=user, keep_session_id=strategy.session_id_of(token),
            )
        except SessionEndedError:
            refuse_as_signed_out()
        if cutoff is not None:
            # Committed by now. Spawned before anything else that can fail, and in the
            # background so a slow mail server doesn't hold up the new token.
            spawn_tracked(
                send_totp_disabled_email(
                    settings=email_settings,
                    branding=email_branding,
                    user_id=user.id,
                    email=user.email,
                    disabled_at=cutoff,
                ),
                name=f"totp-disabled-email:{user.id}",
            )
            events = [AuthEventType.TOTP_DISABLED]
            # Only a recovery code is longer than an authenticator's, and the two are logged apart.
            if len(body.code) > TOTP_DIGITS:
                events.append(AuthEventType.TOTP_RECOVERY_USED)
            await guard.record_success(user.id, events=tuple(events), request=request)
            return TotpDisableResponse(
                disabled=True, access_token=await strategy.reissue(user, token, cutoff=cutoff),
            )

        outcome = await guard.record_code_attempt(
            user.id, valid=False, expect_totp_enabled=True, request=request,
        )
        if outcome is GuardOutcome.LOCKED:
            refuse_as_locked()
        # A double press: the first request turned it off, so this isn't a guess.
        if outcome is GuardOutcome.STATE_CHANGED:
            raise HTTPException(400, "2FA is not enabled")
        raise HTTPException(400, "Invalid code")

    @router.get("/status", response_model=TotpStatusResponse)
    async def totp_status(
        user: TotpRouteUser = Depends(current_active_user),
    ) -> TotpStatusResponse:
        return TotpStatusResponse(enabled=user.totp_enabled)

    @router.post(
        "/login",
        dependencies=list(login_dependencies),
        response_model=TotpLoginResponse,
        response_model_exclude_none=True,
    )
    async def totp_login(
        request: Request,
        body: TotpLoginRequest,
        user_manager: PlatformBaseUserManager = Depends(get_user_manager),
    ) -> TotpLoginResponse:
        """Email + password + optional code.

        A TOTP-enabled user with no code gets ``{"detail": "totp_required"}``
        with HTTP 200. Otherwise the response carries the access token.
        """
        user = await verify_login(
            email=body.email,
            password=body.password,
            totp_code=body.totp_code,
            request=request,
            user_manager=user_manager,
            totp_service=totp_service,
        )
        if user is None:
            return TotpLoginResponse(detail="totp_required")
        await user_manager.account_guard.record_event(
            AuthEventType.LOGIN_SUCCESS, user_id=user.id, request=request, succeeded=True,
        )
        token = await get_jwt_strategy().write_token(user)
        return TotpLoginResponse(access_token=token, token_type="bearer")

    return router


__all__ = ["build_totp_router"]
