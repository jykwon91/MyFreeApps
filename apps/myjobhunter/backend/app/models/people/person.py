import uuid
from datetime import date, datetime, timezone
from typing import TYPE_CHECKING

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.enums import ContactRole, PersonStatus
from app.core.linkedin_profile import LINKEDIN_SLUG_MAX_LEN
from app.db.base import Base

if TYPE_CHECKING:
    from app.models.application.application import Application
    from app.models.company.company import Company

# The name of the unique index a second save of the same profile violates.
PERSON_LINKEDIN_UNIQUE_NAME = "uq_people_user_linkedin_slug"


class Person(Base):
    """Someone at a company, saved with or without an application."""

    __tablename__ = "people"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    company_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("companies.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    application_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("applications.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    title: Mapped[str | None] = mapped_column(String(200), nullable=True)
    email: Mapped[str | None] = mapped_column(String(320), nullable=True)
    linkedin_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    # NULL with a URL set: an older value that isn't a profile link, or a later
    # copy of a profile another row already holds.
    linkedin_slug: Mapped[str | None] = mapped_column(String(LINKEDIN_SLUG_MAX_LEN), nullable=True)
    role: Mapped[str | None] = mapped_column(String(20), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Drafted by Claude, then edited by the user. The app never sends either.
    connection_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    follow_up_message: Mapped[str | None] = mapped_column(Text, nullable=True)

    status: Mapped[str] = mapped_column(
        String(20),
        default=PersonStatus.TO_CONTACT,
        server_default=PersonStatus.TO_CONTACT,
        nullable=False,
    )
    # NULL until the status is first changed.
    status_changed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # A calendar day in the user's own timezone, not a moment.
    next_follow_up_on: Mapped[date | None] = mapped_column(Date, nullable=True)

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

    company: Mapped["Company"] = relationship("Company", back_populates="people")
    application: Mapped["Application | None"] = relationship("Application", back_populates="people")

    __table_args__ = (
        CheckConstraint(
            f"role IS NULL OR role IN ({', '.join(repr(r) for r in ContactRole.ALL)})",
            name="chk_people_role",
        ),
        CheckConstraint(
            f"status IN ({', '.join(repr(s) for s in PersonStatus.ALL)})",
            name="chk_people_status",
        ),
        CheckConstraint(
            "linkedin_slug IS NULL OR linkedin_slug = lower(linkedin_slug)",
            name="chk_people_linkedin_slug_lowercase",
        ),
        Index(
            PERSON_LINKEDIN_UNIQUE_NAME,
            "user_id",
            "linkedin_slug",
            unique=True,
            postgresql_where=text("linkedin_slug IS NOT NULL"),
        ),
        Index(
            "ix_people_user_follow_up",
            "user_id",
            "next_follow_up_on",
            postgresql_where=text("next_follow_up_on IS NOT NULL"),
        ),
    )
