"""Shared ``POST /errors``: errors phones and websites report, signed in or not.

Each app mounts it from ``app/api/client_errors.py``::

    limits = ClientErrorLimits()
    router = build_client_errors_router(
        current_user_optional=current_user_optional,
        get_db=get_db,
        unit_of_work_factory=unit_of_work,
        report_model=ClientErrorReport,
        limits=limits,
    )

Signed out is allowed on purpose: the sign-up and forgot-password captcha fail
before anyone is signed in. A missing, expired or rejected token is not a 401;
the report is kept as signed out. Limited per user when signed in, per client
network when not (``limits``), and app-wide by what the table already holds
(``client_error_report_service``). Host Caddy strips ``/api``, so the path
carries none.
"""
from __future__ import annotations

from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import AbstractAsyncContextManager

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.auth.released_current_user import released_current_user
from platform_shared.core.auth_messages import RATE_LIMIT_GENERIC_DETAIL
from platform_shared.core.client_error_constants import CLIENT_ERROR_IPV6_PREFIX
from platform_shared.core.client_error_limits import ClientErrorLimits
from platform_shared.core.client_error_reporter import ClientErrorReporter
from platform_shared.core.client_network import network_of
from platform_shared.core.rate_limit import RateLimiter
from platform_shared.core.request_utils import get_client_ip
from platform_shared.db.models.client_error_report import ClientErrorReportMixin
from platform_shared.schemas.client_error.client_error_report_create import ClientErrorReportCreate
from platform_shared.services.client_error_report_service import record_client_error

CLIENT_ERRORS_PATH = "/errors"


def _too_many() -> HTTPException:
    return HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=RATE_LIMIT_GENERIC_DETAIL)


def build_client_errors_router(
    *,
    current_user_optional: Callable[..., Awaitable[ClientErrorReporter | None]],
    get_db: Callable[..., AsyncIterator[AsyncSession]],
    unit_of_work_factory: Callable[[], AbstractAsyncContextManager[AsyncSession]],
    report_model: type[ClientErrorReportMixin],
    limits: ClientErrorLimits,
) -> APIRouter:
    """Build the router.

    Args:
        current_user_optional: The app's ``fastapi_users.current_user(..., optional=True)``,
            resolving to the user or None.
        get_db: The app's ``get_db``. The connection that looked up the user is
            handed back before the write, which has its own transaction.
        unit_of_work_factory: The app's ``unit_of_work``.
        report_model: The app's ``ClientErrorReport`` (``ClientErrorReportMixin`` plus ``user_id``).
        limits: The app's ``ClientErrorLimits``, which its test helpers can reset.
    """
    router = APIRouter(tags=["errors"])
    reporter = released_current_user(current_user_optional, get_db)

    @router.post(
        CLIENT_ERRORS_PATH,
        status_code=status.HTTP_204_NO_CONTENT,
        response_class=Response,
    )
    async def report_client_error(
        body: ClientErrorReportCreate,
        request: Request,
        user: ClientErrorReporter | None = Depends(reporter),
    ) -> None:
        limiter: RateLimiter
        if user is not None:
            limiter, key = limits.user, str(user.id)
        else:
            limiter, key = limits.anonymous, network_of(get_client_ip(request), ipv6_prefix=CLIENT_ERROR_IPV6_PREFIX)
        # A sender over their own limit is refused before the caps are counted.
        if limiter.retry_after_seconds(key) is not None:
            raise _too_many()
        stored = await record_client_error(
            unit_of_work_factory=unit_of_work_factory,
            report_model=report_model,
            report=body,
            user_id=user.id if user is not None else None,
            limits=limits,
            charge_sender=lambda: limiter.check(key),
        )
        if stored is None:
            raise _too_many()

    return router


__all__ = ["CLIENT_ERRORS_PATH", "build_client_errors_router"]
