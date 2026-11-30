import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Index,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.encrypted_string_type import EncryptedString
from app.db.base import Base


class WelcomeManual(Base):
    """A guest welcome manual — a host-authored guide (Wi-Fi, trash, laundry,
    parking, check-out) that gets emailed to guests as a PDF.

    Standalone + org-scoped. ``property_id`` is an OPTIONAL tag linking the
    manual to a physical property; it is ``SET NULL`` on property delete so
    the manual's content outlives any single property row.
    """

    __tablename__ = "welcome_manuals"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    property_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("properties.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )

    title: Mapped[str] = mapped_column(String(200), nullable=False)
    # Greeting shown at the top of the emailed PDF / email body. Optional.
    intro_text: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Public guest share link (PR: PIN-protected share). ``share_token`` is an
    # opaque, unguessable URL segment (``secrets.token_urlsafe``) — Postgres
    # UNIQUE treats NULLs as distinct, so a plain ``unique=True`` is correct
    # even though most manuals never enable sharing. ``share_pin`` is the
    # short guest-facing access code gating ALL manual content (Wi-Fi,
    # check-in, etc.) — stored reversibly via ``EncryptedString`` (NOT a
    # one-way hash) because the host must be able to view/copy the current
    # PIN in their editor to re-share it. Both are cleared together on revoke.
    # The UNIQUE constraint is declared in ``__table_args__`` (not ``unique=True``
    # on the column) so its name matches the migration's
    # ``uq_welcome_manuals_share_token`` — otherwise SQLAlchemy auto-names it
    # ``welcome_manuals_share_token_key`` and ``alembic --autogenerate`` reports
    # spurious constraint churn on every future run.
    share_token: Mapped[str | None] = mapped_column(String(48), nullable=True)
    share_pin: Mapped[str | None] = mapped_column(EncryptedString(10), nullable=True)
    key_version: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, default=1, server_default="1",
    )

    # Guest-PIN guessing bound across every client network (the per-network
    # lockout lives in ``welcome_manual_unlock_attempts``). ``failed_unlock_count``
    # is the wrong PINs made since this PIN / link was set, less those of guests
    # who then got in; it is never reset by a success. Reaching the cap sets
    # ``share_frozen_at``, after which every unlock is refused, the right PIN
    # too. Setting, rotating, renewing or revoking the share zeroes both (and the
    # refund count below). Writers hold the manual's row lock
    # (``welcome_manual_share_service.unlock_public``).
    failed_unlock_count: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, default=0, server_default="0",
    )
    share_frozen_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True,
    )
    # Misses taken back off ``failed_unlock_count`` by guests who got in, over
    # the life of this PIN / link; capped by ``forgive_budget`` so the wrong
    # PINs a PIN can meet stay bounded. Zeroed with the two above.
    forgiven_unlock_count: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, default=0, server_default="0",
    )

    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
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
        onupdate=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
    )

    __table_args__ = (
        # Name aligned to the migration (see share_token comment above).
        UniqueConstraint("share_token", name="uq_welcome_manuals_share_token"),
        # List view — active manuals for an org, newest first.
        Index(
            "ix_welcome_manuals_org_active",
            "organization_id",
            postgresql_where=text("deleted_at IS NULL"),
        ),
        # "Manuals tagged to this property" lookup.
        Index(
            "ix_welcome_manuals_org_property",
            "organization_id", "property_id",
        ),
    )
