"""Shared ``POST /errors``: errors phones and websites report, signed in or not.

Each app mounts it from ``app/api/client_errors.py``::

    limits = ClientErrorLimits()
    router = build_client_errors_router(
        current_user_optional=current_user_optional,
        get_db=get_db,
        unit_of_work_factory=unit_of_work,
        report_model=ClientErrorReport,
        limits=limits,
        allowed_origins=settings.cors_origins,
    )

Only a JSON body is taken (415 otherwise; see ``json_from_allowed_origin``), and a
request with an ``Origin`` only from ``allowed_origins`` (403 otherwise): a page on
another site could otherwise post one with no CORS preflight. Phones send no ``Origin``.

Signed out is allowed on purpose: the sign-up and forgot-password captcha fail
before anyone is signed in. A missing, expired or rejected token is not a 401;
the report is kept as signed out. Limited per user when signed in; when not,
per client network (IPv4 address or IPv6 /64) and per IPv6 /48 (``limits``, per
API worker); and app-wide by hourly caps counted in the table
(``client_error_report_service``), which also keeps at most a fixed number of
signed-out reports, the oldest making room for new ones. Neither a sender over
their limit nor a report sent while a full cap is remembered (``limits``) uses
a database connection beyond looking up a signed-in user.
Host Caddy strips ``/api``, so the path carries none.
"""
from __future__ import annotations

import logging
from collections.abc import AsyncIterator, Awaitable, Callable, Sequence
from contextlib import AbstractAsyncContextManager

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.auth.released_current_user import released_current_user
from platform_shared.core.auth_messages import RATE_LIMIT_GENERIC_DETAIL
from platform_shared.core.client_error_limits import ClientErrorLimits
from platform_shared.core.client_error_reporter import ClientErrorReporter
from platform_shared.core.json_from_allowed_origin import json_from_allowed_origin
from platform_shared.db.models.client_error_report import ClientErrorReportMixin
from platform_shared.schemas.client_error.client_error_report_create import ClientErrorReportCreate
from platform_shared.services.client_error_report_service import record_client_error

CLIENT_ERRORS_PATH = "/errors"

# A sender over their own limit, at most once an hour per kind of sender per worker. Reaches Sentry.
logger = logging.getLogger(__name__)


def _too_many() -> HTTPException:
    return HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=RATE_LIMIT_GENERIC_DETAIL)


def build_client_errors_router(
    *,
    current_user_optional: Callable[..., Awaitable[ClientErrorReporter | None]],
    get_db: Callable[..., AsyncIterator[AsyncSession]],
    unit_of_work_factory: Callable[[], AbstractAsyncContextManager[AsyncSession]],
    report_model: type[ClientErrorReportMixin],
    limits: ClientErrorLimits,
    allowed_origins: Sequence[str],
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
        allowed_origins: The app's ``settings.cors_origins``: its website, the only
            browser origin that may send reports. Each must be a bare origin (the
            build raises ``ValueError`` otherwise). The app's CORS ``allow_origin_regex``
            is not honoured: MyBookkeeper's matches its Chrome extension, which never
            sends an error report.
    """
    router = APIRouter(tags=["errors"])
    reporter = released_current_user(current_user_optional, get_db)

    # A route dependency runs before the sign-in lookup and the limits, so a refused request costs neither.
    @router.post(
        CLIENT_ERRORS_PATH,
        status_code=status.HTTP_204_NO_CONTENT,
        response_class=Response,
        dependencies=[Depends(json_from_allowed_origin(allowed_origins))],
    )
    async def report_client_error(
        body: ClientErrorReportCreate,
        request: Request,
        user: ClientErrorReporter | None = Depends(reporter),
    ) -> None:
        user_id = user.id if user is not None else None
        # A sender over their own limit is refused before the caps are counted.
        if limits.sender_is_limited(user_id, request):
            sender_limit = limits.sender_limit_kind(user_id)
            if limits.first_time_this_window(sender_limit):
                # Names no sender: it would name only a window's first, and it reaches Sentry.
                logger.warning("Client error reports refused: a sender used up its own %s limit", sender_limit.value)
            raise _too_many()
        stored = await record_client_error(
            unit_of_work_factory=unit_of_work_factory,
            report_model=report_model,
            report=body,
            user_id=user_id,
            limits=limits,
            charge_sender=lambda: limits.charge_sender(user_id, request),
        )
        if stored is None:
            raise _too_many()

    return router


__all__ = ["CLIENT_ERRORS_PATH", "build_client_errors_router"]
