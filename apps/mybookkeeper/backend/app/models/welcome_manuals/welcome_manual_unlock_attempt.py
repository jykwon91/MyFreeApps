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
    link. The network is ``client_network_key`` — the IPv4 address or the IPv6
    /64, so rotating addresses inside one /64 shares one row — stored as
    ``network_hmac``, its keyed SHA-256 (``guide_unlock_network_digest``), so
    the table holds no guest addresses.

    Two counts, both bumped only on a wrong PIN:
      * ``failed_count`` / ``locked_until`` drive the network's lockout. The
        count starts again from 0 once the last miss (``updated_at``) is a
        lockout window old; reaching the cap sets ``locked_until`` (during
        which even a correct PIN is rejected) and resets the count.
      * ``misses_since_success`` is never reset by the window or a lockout: it
        is what the network's next success takes back off the manual's
        ``failed_unlock_count`` (up to ``SHARE_FORGIVE_CAP``, within the PIN's
        refund budget).

    The row is deleted on a successful unlock, when the host sets a new PIN or
    link or stops sharing, and when the manual is deleted (soft or hard). While the PIN lives, rows are bounded by the
    manual's freeze cap: each holds at least one miss still counted on the
    manual. Writers serialize on the manual's row lock
    (``welcome_manual_share_service.unlock_public``).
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
    network_hmac: Mapped[str] = mapped_column(String(64), nullable=False)
    failed_count: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, default=0, server_default="0",
    )
    locked_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    misses_since_success: Mapped[int] = mapped_column(
        SmallInteger, nullable=False, default=0, server_default="0",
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
        onupdate=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
    )

    __table_args__ = (
        UniqueConstraint(
            "manual_id", "network_hmac",
            name="uq_welcome_manual_unlock_attempts_manual_network",
        ),
    )
