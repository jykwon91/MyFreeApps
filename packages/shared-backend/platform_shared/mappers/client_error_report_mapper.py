"""Build an app's ``ClientErrorReport`` row from a validated, scrubbed report, and export one."""
from __future__ import annotations

import uuid
from typing import TypeVar

from platform_shared.db.models.client_error_report import ClientErrorReportMixin
from platform_shared.schemas.client_error.client_error_report_create import ClientErrorReportCreate

ReportT = TypeVar("ReportT", bound=ClientErrorReportMixin)


def to_client_error_report_row(
    report_model: type[ReportT], report: ClientErrorReportCreate, *, user_id: uuid.UUID | None,
) -> ReportT:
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


def client_error_report_to_export_dict(report: ClientErrorReportMixin) -> dict[str, object]:
    """One report in the user's data export. Its stack is left out: ``CLIENT_ERROR_EXPORT_EXCLUDED_COLUMNS``."""
    return {
        "id": str(report.id),
        "user_id": str(report.user_id) if report.user_id is not None else None,
        "platform": report.platform,
        "kind": report.kind,
        "app_version": report.app_version,
        "screen": report.screen,
        "error_code": report.error_code,
        "tags": dict(report.tags or {}),
        "message": report.message,
        "occurred_at": report.occurred_at.isoformat() if report.occurred_at else None,
        "created_at": report.created_at.isoformat() if report.created_at else None,
    }
