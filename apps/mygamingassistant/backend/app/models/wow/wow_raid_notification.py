"""WowRaidNotification — outbox for scheduled bot messages.

event_id FK → wow_raid_event (ON DELETE CASCADE).

Uniqueness for NULL target_user_id (channel posts) requires a partial index
because standard UNIQUE constraints treat NULL as distinct (every NULL would
be unique, allowing duplicates).  Two partial indexes cover the two cases:

  uq_wowraidnotif_channel_post:
      UNIQUE(event_id, kind, due_at) WHERE target_user_id IS NULL
      Prevents scheduling the same channel-post twice at the same time.

  uq_wowraidnotif_user_notif:
      UNIQUE(event_id, kind, target_user_id, due_at) WHERE target_user_id IS NOT NULL
      Prevents scheduling the same DM-to-user twice.

INSERT ... ON CONFLICT DO NOTHING (no target clause) catches conflicts on
either partial index — safe to call from schedule_for_event idempotently.

Workers claim due rows with SELECT ... FOR UPDATE SKIP LOCKED, set claimed_at,
then call mark_sent or mark_failed.  Rows with attempts >= MAX_ATTEMPTS are
excluded from future claims (give-up semantics without extra columns).
``next_attempt_at`` (migration 0027) holds a row back after a failure
(exponential backoff) or while a ``dm_fallback`` waits for its DMs.

Delivery bookkeeping (migration 0068, see raid_notification_delivery):
``send_started_at`` is set just before a message goes to Discord and cleared
once its result is recorded, so a row left with it set may already have been
delivered.  ``delivered_message_ids`` holds the Discord id of each message
(chunk) delivered so far, in order; a retry starts at the next chunk.

Row shapes the worker produces (see raid_notification_worker):
  * ``consumables_reminder`` with target_user_id NULL is the per-raid
    trigger; processing it fans out one ``consumables_reminder`` row per
    player (target_user_id set, same due_at) plus one ``dm_fallback`` row.
  * ``raid_cancelled`` is never scheduled: the cancel flow announces
    synchronously and drops every pending row.  The kind stays in the CHECK
    for compatibility; the worker skips any such row.
"""
import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Integer, String, Text, func, text
from sqlalchemy.dialects.postgresql import ARRAY, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base

NOTIFICATION_KINDS = (
    "signup_nudge",
    "consumables_reminder",
    "ready_check",
    "raid_cancelled",
    # One combined "I couldn't DM …" channel post per raid (migration 0027).
    "dm_fallback",
)

MAX_ATTEMPTS = 5


class WowRaidNotification(Base):
    __tablename__ = "wow_raid_notification"
    __table_args__ = (
        CheckConstraint(
            f"kind IN {NOTIFICATION_KINDS!r}",
            name="ck_wowraidnotif_kind",
        ),
        # Partial unique index — channel posts (target_user_id IS NULL).
        Index(
            "uq_wowraidnotif_channel_post",
            "event_id",
            "kind",
            "due_at",
            unique=True,
            postgresql_where=text("target_user_id IS NULL"),
        ),
        # Partial unique index — per-user DMs (target_user_id IS NOT NULL).
        Index(
            "uq_wowraidnotif_user_notif",
            "event_id",
            "kind",
            "target_user_id",
            "due_at",
            unique=True,
            postgresql_where=text("target_user_id IS NOT NULL"),
        ),
        # A closed row has no send in doubt.
        CheckConstraint(
            "sent_at IS NULL OR send_started_at IS NULL",
            name="ck_wowraidnotif_send_settled",
        ),
        # Covering index for claim_due: scan only pending rows, skip sent.
        Index(
            "ix_wowraidnotif_due_pending",
            "due_at",
            postgresql_where=text("sent_at IS NULL"),
        ),
        Index("ix_wowraidnotif_event_id", "event_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=func.gen_random_uuid(),
    )
    event_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("wow_raid_event.id", ondelete="CASCADE"),
        nullable=False,
    )
    kind: Mapped[str] = mapped_column(String(40), nullable=False)
    # null = channel post; non-null = DM to this Discord user ID.
    target_user_id: Mapped[Optional[str]] = mapped_column(
        String(32), nullable=True
    )
    due_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False
    )
    sent_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    attempts: Mapped[int] = mapped_column(
        Integer, nullable=False, default=0, server_default="0"
    )
    last_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    # Not claimable before this time (retry backoff / fallback wait); null =
    # claimable as soon as due.  Migration 0027.
    next_attempt_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # Set by claim_due (and renewed just before each send); cleared when
    # mark_sent/mark_failed runs.
    claimed_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # When the first attempt at the next undelivered chunk went out with no
    # recorded result yet; null = no send in doubt.  Migration 0068.
    send_started_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    # Discord message id of each chunk delivered so far.  Migration 0068.
    delivered_message_ids: Mapped[list[str]] = mapped_column(
        ARRAY(String(32)), nullable=False, default=list, server_default="{}"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
    )
