import uuid
from datetime import datetime, timezone

from sqlalchemy import CheckConstraint, String, DateTime, ForeignKey, Index, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID

from app.core.org_role_enums import ORG_ROLES_SQL, OrgRole
from app.db.base import Base

__all__ = ["OrgRole", "OrganizationMember"]  # OrgRole is imported from here across the app


class OrganizationMember(Base):
    __tablename__ = "organization_members"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"))
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"))
    org_role: Mapped[str] = mapped_column(String(20))
    invited_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    __table_args__ = (
        UniqueConstraint("organization_id", "user_id", name="uq_org_member"),
        Index("ix_org_members_user_id", "user_id"),
        # One owner per organization.
        Index(
            "uq_org_owner",
            "organization_id",
            unique=True,
            postgresql_where=text("org_role = 'owner'"),
            sqlite_where=text("org_role = 'owner'"),
        ),
        CheckConstraint(f"org_role IN {ORG_ROLES_SQL}", name="ck_org_role_valid"),
    )

    organization = relationship("Organization", back_populates="members")
    user = relationship("User", foreign_keys=[user_id])
    inviter = relationship("User", foreign_keys=[invited_by])
