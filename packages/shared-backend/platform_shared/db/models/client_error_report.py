"""One error a phone or website reported: every column except ``user_id``.

Each app declares the concrete model with ``user_id``, whose foreign key names
the app's own user table (the ``RefreshSessionMixin`` shape)::

    class ClientErrorReport(ClientErrorReportMixin, Base):
        user_id: Mapped[uuid.UUID | None] = mapped_column(
            UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"),
            nullable=True, index=True,
        )

``user_id`` is NULL for reports sent signed out (sign-up, forgot password),
and for reports sent signed in whose token had expired or was refused. When it
is set it cascades: a report can quote what the user was doing, so deleting the
account deletes the reports tied to it. Reports kept as signed out can't be
tied to anyone. They are deleted by retention, or sooner, oldest first, when
there are ``CLIENT_ERROR_SIGNED_OUT_ROW_CEILING`` of them and another arrives.

Rows are written once and never changed, so there is no ``updated_at``
(the ``auth_events`` shape). Rows older than ``CLIENT_ERROR_RETENTION_DAYS``
are deleted a batch at a time as new reports arrive, and at startup.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import TYPE_CHECKING, Any

from sqlalchemy import CheckConstraint, DateTime, Index, String, Text, func, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, declared_attr, mapped_column

from platform_shared.core.client_error_constants import (
    CLIENT_ERROR_APP_VERSION_MAX_LENGTH,
    CLIENT_ERROR_CODE_MAX_LENGTH,
    CLIENT_ERROR_KIND_COLUMN_LENGTH,
    CLIENT_ERROR_KINDS,
    CLIENT_ERROR_MESSAGE_MAX_LENGTH,
    CLIENT_ERROR_PLATFORM_COLUMN_LENGTH,
    CLIENT_ERROR_PLATFORMS,
    CLIENT_ERROR_SCREEN_MAX_LENGTH,
)
from platform_shared.core.sql_in_list import sql_in_list

CLIENT_ERROR_REPORTS_TABLE = "client_error_reports"


def _now() -> datetime:
    return datetime.now(timezone.utc)


class ClientErrorReportMixin:
    __tablename__ = CLIENT_ERROR_REPORTS_TABLE

    if TYPE_CHECKING:
        # Declared by each app's model, whose foreign key names its user table.
        user_id: Mapped[uuid.UUID | None]

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=text("gen_random_uuid()"),
    )
    platform: Mapped[str] = mapped_column(String(CLIENT_ERROR_PLATFORM_COLUMN_LENGTH), nullable=False)
    kind: Mapped[str] = mapped_column(String(CLIENT_ERROR_KIND_COLUMN_LENGTH), nullable=False)
    app_version: Mapped[str | None] = mapped_column(String(CLIENT_ERROR_APP_VERSION_MAX_LENGTH), nullable=True)
    screen: Mapped[str | None] = mapped_column(String(CLIENT_ERROR_SCREEN_MAX_LENGTH), nullable=True)
    error_code: Mapped[str | None] = mapped_column(String(CLIENT_ERROR_CODE_MAX_LENGTH), nullable=True)
    tags: Mapped[dict[str, str]] = mapped_column(
        JSONB, nullable=False, default=dict, server_default=text("'{}'"),
    )
    message: Mapped[str] = mapped_column(String(CLIENT_ERROR_MESSAGE_MAX_LENGTH), nullable=False)
    # Cut to CLIENT_ERROR_STACK_MAX_LENGTH bytes before it is stored.
    stack: Mapped[str | None] = mapped_column(Text, nullable=True)
    # The phone's clock when it happened. A fatal error is sent on the next
    # launch, so this can be long before created_at. Untrusted: phones' clocks
    # can be wrong.
    occurred_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now, server_default=func.now(),
    )

    @declared_attr.directive
    def __table_args__(cls) -> tuple[Any, ...]:
        table = CLIENT_ERROR_REPORTS_TABLE
        return (
            CheckConstraint(
                f"platform IN {sql_in_list(CLIENT_ERROR_PLATFORMS)}",
                name=f"ck_{table}_platform",
            ),
            CheckConstraint(
                f"kind IN {sql_in_list(CLIENT_ERROR_KINDS)}",
                name=f"ck_{table}_kind",
            ),
            # Recent errors, and the retention delete.
            Index(f"ix_{table}_created_at", "created_at"),
            # The signed-out reports by age: deleting the oldest to make room at
            # the signed-out ceiling, without walking past every older signed-in
            # report in the created_at index, and the signed-out hourly count.
            Index(
                f"ix_{table}_signed_out_created_at",
                "created_at",
                postgresql_where=text("user_id IS NULL"),
                sqlite_where=text("user_id IS NULL"),
            ),
            # Errors with one code, newest first. Most reports have no code.
            Index(
                f"ix_{table}_error_code_created_at",
                "error_code",
                "created_at",
                postgresql_where=text("error_code IS NOT NULL"),
                sqlite_where=text("error_code IS NOT NULL"),
            ),
        )


__all__ = ["CLIENT_ERROR_REPORTS_TABLE", "ClientErrorReportMixin"]
