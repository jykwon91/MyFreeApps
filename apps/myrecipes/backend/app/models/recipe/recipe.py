"""Recipe -- the top-level container a user owns.

The "current" version is always the latest (highest ``version_number``); there
is no ``current_version_id`` pointer, which keeps recipe -> version a clean
one-to-many with no circular FK. Restoring an older version copies it forward
as a new latest version (see ``services/recipe/recipe_service.restore_version``).

``visibility`` is 'private' (owner only) or 'public' (readable by anyone, signed out included).

Soft-deleted (``deleted_at``) because users expect to undo a deleted recipe.
"""
import uuid
from datetime import datetime, timezone

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, String, Text, func, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.recipe_visibility import VISIBILITY_PRIVATE
from app.db.base import Base


class Recipe(Base):
    __tablename__ = "recipe"
    __table_args__ = (
        CheckConstraint(
            "visibility IN ('private', 'public')",
            name="ck_recipe_visibility",
        ),
        Index("ix_recipe_user_id", "user_id"),
        # Match the list ORDER BY (updated_at DESC, id DESC) so a page reads off the index.
        Index(
            "ix_recipe_live_updated_at_id",
            text("updated_at DESC"), text("id DESC"),
            postgresql_where=text("deleted_at IS NULL"),
        ),
        Index(
            "ix_recipe_user_live_updated_at_id",
            "user_id", text("updated_at DESC"), text("id DESC"),
            postgresql_where=text("deleted_at IS NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=func.gen_random_uuid(),
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    source: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    # Private until the owner shares it; only a 'public' recipe is readable by anyone else.
    visibility: Mapped[str] = mapped_column(
        String(16),
        nullable=False,
        default=VISIBILITY_PRIVATE,
        server_default=VISIBILITY_PRIVATE,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
        onupdate=lambda: datetime.now(timezone.utc),
    )
    deleted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True,
    )
