"""Shared ``POST /errors``: errors phones and websites report, signed in or not.

Each app mounts it with::

    app.include_router(build_client_errors_router(
        current_user_optional=current_user_optional,
        get_db=get_db,
        unit_of_work_factory=unit_of_work,
        report_model=ClientErrorReport,
    ))

Signed out is allowed on purpose: the sign-up and forgot-password captcha fail
before anyone is signed in. A missing, expired or rejected token is not a 401;
the report is kept as signed out. Limited per user when signed in, per client IP
when not, and per worker overall (``client_error_constants``). Host Caddy strips
``/api``, so the path carries none.
"""
from __future__ import annotations

from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import AbstractAsyncContextManager
from typing import Any

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.auth.released_current_user import released_current_user
from platform_shared.core.client_error_constants import (
    CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR,
    CLIENT_ERROR_GLOBAL_MAX_PER_HOUR,
    CLIENT_ERROR_RATE_WINDOW_SECONDS,
    CLIENT_ERROR_USER_MAX_PER_HOUR,
)
from platform_shared.core.rate_limit import RateLimiter
from platform_shared.core.request_utils import get_client_ip
from platform_shared.schemas.client_error.client_error_report_create import ClientErrorReportCreate
from platform_shared.services.client_error_report_service import record_client_error

CLIENT_ERRORS_PATH = "/errors"
_GLOBAL_KEY = "all"


def build_client_errors_router(
    *,
    current_user_optional: Callable[..., Awaitable[Any]],
    get_db: Callable[..., AsyncIterator[AsyncSession]],
    unit_of_work_factory: Callable[[], AbstractAsyncContextManager[AsyncSession]],
    report_model: type[Any],
) -> APIRouter:
    """Build the router.

    Args:
        current_user_optional: The app's ``fastapi_users.current_user(..., optional=True)``,
            resolving to the user or None.
        get_db: The app's ``get_db``. The connection that looked up the user is
            handed back before the write, which has its own transaction.
        unit_of_work_factory: The app's ``unit_of_work``.
        report_model: The app's ``ClientErrorReport`` (``ClientErrorReportMixin`` plus ``user_id``).

    The limiters belong to the router, so each app (and each test) has its own.
    """
    router = APIRouter(tags=["errors"])
    reporter = released_current_user(current_user_optional, get_db)
    user_limiter = RateLimiter(CLIENT_ERROR_USER_MAX_PER_HOUR, CLIENT_ERROR_RATE_WINDOW_SECONDS)
    anonymous_limiter = RateLimiter(CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR, CLIENT_ERROR_RATE_WINDOW_SECONDS)
    global_limiter = RateLimiter(CLIENT_ERROR_GLOBAL_MAX_PER_HOUR, CLIENT_ERROR_RATE_WINDOW_SECONDS)

    @router.post(
        CLIENT_ERRORS_PATH,
        status_code=status.HTTP_204_NO_CONTENT,
        response_class=Response,
    )
    async def report_client_error(
        body: ClientErrorReportCreate,
        request: Request,
        user: Any = Depends(reporter),
    ) -> None:
        # The sender's own bucket first: a refusal there doesn't spend the shared one.
        if user is not None:
            user_limiter.check(str(user.id))
        else:
            anonymous_limiter.check(get_client_ip(request))
        global_limiter.check(_GLOBAL_KEY)
        await record_client_error(
            unit_of_work_factory=unit_of_work_factory,
            report_model=report_model,
            report=body,
            user_id=user.id if user is not None else None,
        )

    return router


__all__ = ["CLIENT_ERRORS_PATH", "build_client_errors_router"]
