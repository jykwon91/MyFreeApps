"""Account data export mappers: the error reports the user's phone and browser sent."""
from typing import Final

from app.mappers.export.table_export_mapper import TableExportMapper
from app.models.system.client_error_report import ClientErrorReport

CLIENT_ERROR_REPORTS_EXPORT: Final = TableExportMapper(
    ClientErrorReport,
    (
        "id",
        "user_id",
        "platform",
        "kind",
        "app_version",
        "screen",
        "error_code",
        "tags",
        "message",
        "occurred_at",
        "created_at",
    ),
)

SYSTEM_EXPORT_MAPPERS: Final = (CLIENT_ERROR_REPORTS_EXPORT,)
