"""Give a tenant an alternate email address

``applicants.alternate_contact_email`` holds a second address the tenant gets
rent reminders and receipts at, encrypted like ``contact_email``. Changing it
is recorded as ``alternate_contact_email_changed`` on the applicant's history.

Each address's reminder email is sent and recorded on its own, so
``rent_reminder_sends`` gains ``address_slot`` and the one-send-per-reminder
key includes it. Existing rows are the ``primary`` slot, which is what they
were sent to.

Purely additive for existing data. Downgrading deletes the alternate address,
its history entries and the log of reminders sent to it.

Revision ID: altemail261204
Revises: rentkeepover261204
Create Date: 2026-12-04
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "altemail261204"
down_revision: str | None = "rentkeepover261204"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_SENDS = "rent_reminder_sends"
_EVENT_CHECK = "chk_applicant_event_type"
_OLD_KEY = "uq_rent_reminder_sends_plan_due_channel"
_NEW_KEY = "uq_rent_reminder_sends_plan_due_channel_slot"
_NEW_EVENT = "alternate_contact_email_changed"
_PREVIOUS_TYPES = (
    "'lead', 'screening_pending', 'screening_passed', "
    "'screening_failed', 'video_call_done', 'approved', 'lease_sent', "
    "'lease_signed', 'declined', 'note_added', 'screening_initiated', "
    "'screening_completed', 'reference_contacted', 'stage_changed', "
    "'contract_dates_changed', 'tenancy_ended', 'tenancy_restarted', "
    "'tenancy_extended', 'extension_undone', 'sensitive_revealed', "
    "'contact_email_changed', 'contact_phone_changed'"
)


def _replace_event_check(types: str) -> None:
    op.drop_constraint(_EVENT_CHECK, "applicant_events", type_="check")
    op.create_check_constraint(_EVENT_CHECK, "applicant_events", f"event_type IN ({types})")


def upgrade() -> None:
    op.add_column("applicants", sa.Column("alternate_contact_email", sa.String(), nullable=True))
    _replace_event_check(f"{_PREVIOUS_TYPES}, '{_NEW_EVENT}'")

    op.add_column(
        _SENDS,
        sa.Column("address_slot", sa.String(9), nullable=False, server_default="primary"),
    )
    op.create_check_constraint(
        "chk_rent_reminder_send_address_slot", _SENDS, "address_slot IN ('primary', 'alternate')",
    )
    op.create_check_constraint(
        "chk_rent_reminder_send_alternate_email_only",
        _SENDS,
        "channel = 'email' OR address_slot = 'primary'",
    )
    op.drop_constraint(_OLD_KEY, _SENDS, type_="unique")
    op.create_unique_constraint(_NEW_KEY, _SENDS, ["plan_id", "due_date", "channel", "address_slot"])


def downgrade() -> None:
    # The old key allows one email send per reminder, so the alternate's go.
    op.execute(f"DELETE FROM {_SENDS} WHERE address_slot = 'alternate'")
    op.drop_constraint(_NEW_KEY, _SENDS, type_="unique")
    op.create_unique_constraint(_OLD_KEY, _SENDS, ["plan_id", "due_date", "channel"])
    op.drop_constraint("chk_rent_reminder_send_alternate_email_only", _SENDS, type_="check")
    op.drop_constraint("chk_rent_reminder_send_address_slot", _SENDS, type_="check")
    op.drop_column(_SENDS, "address_slot")

    op.execute(f"DELETE FROM applicant_events WHERE event_type = '{_NEW_EVENT}'")
    _replace_event_check(_PREVIOUS_TYPES)
    op.drop_column("applicants", "alternate_contact_email")
