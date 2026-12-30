from datetime import datetime

from fastapi_users.db import SQLAlchemyBaseUserTableUUID
from sqlalchemy import Boolean, DateTime, Index, SmallInteger, String, Text, Enum as SAEnum, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from platform_shared.auth.session_invalidation import SessionInvalidationMixin
from platform_shared.auth.totp_replay_guard import TotpReplayGuardMixin
from platform_shared.core.permissions import Role

from app.db.base import Base

# Re-export for backwards compatibility — many MBK files import Role
# from `app.models.user.user`. The canonical location is now
# `platform_shared.core.permissions.Role`.
__all__ = ["User", "Role"]


class User(SessionInvalidationMixin, TotpReplayGuardMixin, SQLAlchemyBaseUserTableUUID, Base):
    __tablename__ = "users"
    __table_args__ = (
        # Only locked accounts have a locked_until; migration 652c2754ae61 indexes just those.
        Index(
            "ix_users_locked_until",
            "locked_until",
            postgresql_where=text("locked_until IS NOT NULL"),
            sqlite_where=text("locked_until IS NOT NULL"),
        ),
    )

    name: Mapped[str | None] = mapped_column(String(255))
    role: Mapped[Role] = mapped_column(SAEnum(Role), default=Role.USER)

    totp_secret: Mapped[str | None] = mapped_column(String(255), nullable=True)
    totp_enabled: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    totp_recovery_codes: Mapped[str | None] = mapped_column(Text, nullable=True)
    totp_algorithm: Mapped[str] = mapped_column(
        String(10),
        nullable=False,
        default="sha1",
        server_default="sha1",
        comment=(
            "HMAC algorithm used when this user enrolled in TOTP. "
            "'sha1' = grandfathered (enrolled before 2026-05-03); "
            "'sha256' = all new enrollments. "
            "Read by the TOTP verifier to pick the matching pyotp digest."
        ),
    )

    failed_login_count: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0, server_default="0")
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_failed_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    properties = relationship("Property", back_populates="user", cascade="all, delete-orphan")
    documents = relationship("Document", back_populates="user", cascade="all, delete-orphan")
    integrations = relationship("Integration", back_populates="user", cascade="all, delete-orphan")
    processed_emails = relationship("ProcessedEmail", back_populates="user", cascade="all, delete-orphan")
    usage_logs = relationship("UsageLog", back_populates="user", cascade="all, delete-orphan")
    sync_logs = relationship("SyncLog", back_populates="user", cascade="all, delete-orphan")
    email_queue = relationship("EmailQueue", back_populates="user", cascade="all, delete-orphan")
    tenants = relationship("Tenant", back_populates="user", cascade="all, delete-orphan")
