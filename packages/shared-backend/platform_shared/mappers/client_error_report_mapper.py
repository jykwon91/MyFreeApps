"""Build an app's ``ClientErrorReport`` row from a validated, scrubbed report."""
from __future__ import annotations

import uuid
from typing import Any

from platform_shared.schemas.client_error.client_error_report_create import ClientErrorReportCreate


def to_client_error_report_row(
    report_model: type[Any], report: ClientErrorReportCreate, *, user_id: uuid.UUID | None,
) -> Any:
    return report_model(
        id=uuid.uuid4(),
        user_id=user_id,
        platform=report.platform.value,
        kind=report.kind.value,
        app_version=report.app_version,
        screen=report.screen,
        error_code=report.error_code,
        tags=dict(report.tags),
        message=report.message,
        stack=report.stack,
        occurred_at=report.occurred_at,
    )
