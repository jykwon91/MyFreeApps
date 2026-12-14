import uuid
from datetime import date, datetime, timezone

from sqlalchemy import Date, DateTime, ForeignKey, Index, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.linkedin_connection_limits import (
    CONNECTION_COMPANY_MAX_LEN,
    CONNECTION_NAME_MAX_LEN,
    CONNECTION_POSITION_MAX_LEN,
)
from app.core.linkedin_profile import LINKEDIN_SLUG_MAX_LEN
from app.db.base import Base


class LinkedInConnection(Base):
    """A first-degree connection from the user's LinkedIn export. No email is kept."""

    __tablename__ = "linkedin_connections"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False,
    )
    first_name: Mapped[str] = mapped_column(String(CONNECTION_NAME_MAX_LEN), nullable=False)
    last_name: Mapped[str] = mapped_column(String(CONNECTION_NAME_MAX_LEN), nullable=False)
    profile_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    linkedin_slug: Mapped[str | None] = mapped_column(String(LINKEDIN_SLUG_MAX_LEN), nullable=True)
    company_raw: Mapped[str] = mapped_column(String(CONNECTION_COMPANY_MAX_LEN), nullable=False)
    # ``company_key(company_raw)``; "" when there is no company to match.
    company_key: Mapped[str] = mapped_column(String(CONNECTION_COMPANY_MAX_LEN), nullable=False)
    position: Mapped[str] = mapped_column(String(CONNECTION_POSITION_MAX_LEN), nullable=False)
    connected_on: Mapped[date | None] = mapped_column(Date, nullable=True)
    imported_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    __table_args__ = (
        Index("ix_linkedin_connections_user_company", "user_id", "company_key"),
        Index("ix_linkedin_connections_user_slug", "user_id", "linkedin_slug"),
    )
