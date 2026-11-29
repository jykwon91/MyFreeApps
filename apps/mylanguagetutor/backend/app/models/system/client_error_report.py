"""One error a phone or the website reported. See ``ClientErrorReportMixin``."""
import uuid

from sqlalchemy import ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from platform_shared.db.models.client_error_report import ClientErrorReportMixin
from app.db.base import Base


class ClientErrorReport(ClientErrorReportMixin, Base):
    # NULL when sent signed out or with a refused token. Deleting the account deletes
    # the reports tied to it; the signed-out ones go only with retention.
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True,
    )
