import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, ForeignKey, SmallInteger, String, UniqueConstraint, func, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class WelcomeManualUnlockAttempt(Base):
    """Wrong-PIN guesses made against one shared manual by one client network.

    The brute-force lockout is keyed on (manual, client network), so a visitor
    who burns their guesses locks only themselves, not every guest holding the
    link. ``client_network`` is ``client_network_key`` — the IPv4 address or
    the IPv6 /64 — so rotating addresses inside one /64 shares one counter;
    45 characters holds any IP's text form. ``failed_count`` is bumped only on
    a wrong PIN, and starts again from 0 once the last miss (``updated_at``) is
    a lockout window old; reaching the cap sets ``locked_until`` (during which
    even a correct PIN is rejected) and resets the count. The row is deleted on
    a successful unlock, when the host sets a new PIN or link, by the
    scheduler's daily sweep once it holds nothing, and with the manual.
    Writers serialize on the manual's row lock
    (``welcome_manual_share_service.unlock_public``). The manual's own
    ``failed_unlock_count`` bounds all networks together.
    """

    __tablename__ = "welcome_manual_unlock_attempts"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=text("gen_random_uuid()"),
    )
    # Indexed by the unique constraint below, which leads with manual_id.
    manual_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("welcome_manuals.id", ondelete="CASCADE"),
        nullable=False,
    )
    client_network: Mapped[str] = mapped_column(String(45), nullable=False)
    failed_count: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, default=0, server_default="0",
    )
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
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
        UniqueConstraint(
            "manual_id", "client_network",
            name="uq_welcome_manual_unlock_attempts_manual_network",
        ),
    )
