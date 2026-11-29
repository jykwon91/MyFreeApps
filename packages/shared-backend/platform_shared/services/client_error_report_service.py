"""Keep an error a phone or website reported: scrub it, log it, store it, prune old ones."""
from __future__ import annotations

import logging
import uuid
from collections.abc import Callable
from contextlib import AbstractAsyncContextManager
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.core.client_error_constants import (
    CLIENT_ERROR_LOGGER_NAME,
    CLIENT_ERROR_RETENTION_DAYS,
)
from platform_shared.core.scrub_client_error_text import scrub_client_error_text
from platform_shared.mappers.client_error_report_mapper import to_client_error_report_row
from platform_shared.repositories import client_error_report_repo
from platform_shared.schemas.client_error.client_error_report_create import ClientErrorReportCreate

logger = logging.getLogger(CLIENT_ERROR_LOGGER_NAME)


def _scrub_optional(text: str | None) -> str | None:
    return None if text is None else scrub_client_error_text(text)


def scrub_report(report: ClientErrorReportCreate) -> ClientErrorReportCreate:
    """The report with every free-text field scrubbed. The code and enums are pattern-checked already."""
    return report.model_copy(
        update={
            "message": scrub_client_error_text(report.message),
            "stack": _scrub_optional(report.stack),
            "screen": _scrub_optional(report.screen),
            "tags": {key: scrub_client_error_text(value) for key, value in report.tags.items()},
        }
    )


async def record_client_error(
    *,
    unit_of_work_factory: Callable[[], AbstractAsyncContextManager[AsyncSession]],
    report_model: type[Any],
    report: ClientErrorReportCreate,
    user_id: uuid.UUID | None,
    now: datetime | None = None,
) -> uuid.UUID:
    """Store one report and delete those past retention, in one transaction.

    Logged before the write, so the report reaches ``docker compose logs api``
    even when the database can't take it.
    """
    scrubbed = scrub_report(report)
    row = to_client_error_report_row(report_model, scrubbed, user_id=user_id)
    logger.warning(
        "Client error report id=%s platform=%s kind=%s code=%s app_version=%s screen=%s "
        "user_id=%s tags=%s message=%s",
        row.id,
        scrubbed.platform.value,
        scrubbed.kind.value,
        scrubbed.error_code,
        scrubbed.app_version,
        scrubbed.screen,
        user_id,
        scrubbed.tags,
        scrubbed.message,
    )
    cutoff = (now or datetime.now(timezone.utc)) - timedelta(days=CLIENT_ERROR_RETENTION_DAYS)
    async with unit_of_work_factory() as db:
        await client_error_report_repo.delete_created_before(db, report_model, cutoff)
        client_error_report_repo.add(db, row)
    return row.id
