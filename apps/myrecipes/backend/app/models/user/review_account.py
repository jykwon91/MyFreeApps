"""Marks a user as an App Store review account. See ``ReviewAccountMixin``."""
import uuid

from sqlalchemy import ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from platform_shared.db.models.review_account import ReviewAccountMixin
from app.db.base import Base


class ReviewAccount(ReviewAccountMixin, Base):
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True,
    )
