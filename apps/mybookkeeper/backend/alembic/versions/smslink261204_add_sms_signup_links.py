"""Tenants' own text sign-up links

A landlord copies a link tied to one tenant from the tenant's Rent reminders
card. The tenant's answer through it is saved against that tenant, and a yes
from another number updates the number on the tenant record. So:

- ``sms_signup_links`` is added: one row per copied link, holding only the
  keyed code of its random token, when it expires, and when a yes used it.
- ``sms_consents.applicant_id`` is added (web form rows only), set to NULL
  when the tenant is deleted: the answer outlives the tenant record. An answer
  sent through a link has no typed name, so ``signup_name`` is no longer
  required on web form rows (the open page's request still requires it).
- ``contact_phone_changed`` joins the applicant event types.

``sms_consents`` takes an exclusive lock for a moment; it holds a few rows per
tenant, and the public sign-up waits rather than failing.

Downgrade refuses while any answer sent through a link is stored: dropping
its tenant would forget whose answer it was, and the old check can't hold a
web form row with no name.

Revision ID: smslink261204
Revises: smsconsentsrc261203
Create Date: 2026-12-04
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "smslink261204"
down_revision: str | None = "smsconsentsrc261203"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_LINKS = "sms_signup_links"
_CONSENTS = "sms_consents"
_FIELDS_CHECK = "chk_sms_consents_source_fields"
_CONSENT_APPLICANT_FK = "fk_sms_consents_applicant_id_applicants"
_CONSENT_APPLICANT_INDEX = "ix_sms_consents_applicant_id_created_at"
_EVENT_CHECK = "chk_applicant_event_type"

# Frozen copies of the model's checks as of this revision and the previous one.
_FIELDS_CHECK_SQL = (
    "(source = 'web_form' AND consent_version IS NOT NULL"
    " AND consent_text IS NOT NULL AND provider_message_id IS NULL)"
    " OR (source = 'text_reply' AND signup_name IS NULL AND consent_version IS NULL"
    " AND consent_text IS NULL AND client_ip IS NULL AND user_agent IS NULL"
    " AND applicant_id IS NULL AND provider_message_id IS NOT NULL)"
)
_PREVIOUS_FIELDS_CHECK_SQL = (
    "(source = 'web_form' AND signup_name IS NOT NULL AND consent_version IS NOT NULL"
    " AND consent_text IS NOT NULL AND provider_message_id IS NULL)"
    " OR (source = 'text_reply' AND signup_name IS NULL AND consent_version IS NULL"
    " AND consent_text IS NULL AND client_ip IS NULL AND user_agent IS NULL"
    " AND provider_message_id IS NOT NULL)"
)
_PREVIOUS_EVENT_TYPES = (
    "'lead', 'screening_pending', 'screening_passed', "
    "'screening_failed', 'video_call_done', 'approved', 'lease_sent', "
    "'lease_signed', 'declined', 'note_added', 'screening_initiated', "
    "'screening_completed', 'reference_contacted', 'stage_changed', "
    "'contract_dates_changed', 'tenancy_ended', 'tenancy_restarted', "
    "'tenancy_extended', 'extension_undone', 'sensitive_revealed', "
    "'contact_email_changed'"
)


def _set_lock_timeout() -> None:
    if op.get_bind().dialect.name == "postgresql":
        op.execute("SET LOCAL lock_timeout = '5s'")


def upgrade() -> None:
    _set_lock_timeout()
    op.create_table(
        _LINKS,
        sa.Column(
            "id",
            postgresql.UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "organization_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("organizations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "applicant_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("applicants.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("token_hash", sa.String(64), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now(),
        ),
        sa.CheckConstraint(
            "length(token_hash) = 64", name="chk_sms_signup_links_token_hash_length",
        ),
        sa.CheckConstraint("expires_at > created_at", name="chk_sms_signup_links_expiry"),
    )
    op.create_index("uq_sms_signup_links_token_hash", _LINKS, ["token_hash"], unique=True)
    op.create_index("ix_sms_signup_links_applicant_id", _LINKS, ["applicant_id"])
    op.create_index("ix_sms_signup_links_organization_id", _LINKS, ["organization_id"])
    op.create_index("ix_sms_signup_links_user_id", _LINKS, ["user_id"])

    op.add_column(
        _CONSENTS, sa.Column("applicant_id", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.create_foreign_key(
        _CONSENT_APPLICANT_FK, _CONSENTS, "applicants", ["applicant_id"], ["id"],
        ondelete="SET NULL",
    )
    op.create_index(_CONSENT_APPLICANT_INDEX, _CONSENTS, ["applicant_id", "created_at"])
    op.drop_constraint(_FIELDS_CHECK, _CONSENTS, type_="check")
    op.create_check_constraint(_FIELDS_CHECK, _CONSENTS, _FIELDS_CHECK_SQL)

    op.drop_constraint(_EVENT_CHECK, "applicant_events", type_="check")
    op.create_check_constraint(
        _EVENT_CHECK,
        "applicant_events",
        f"event_type IN ({_PREVIOUS_EVENT_TYPES}, 'contact_phone_changed')",
    )


def downgrade() -> None:
    _set_lock_timeout()
    linked = op.get_bind().execute(
        sa.text(
            f"SELECT count(*) FROM {_CONSENTS}"
            " WHERE applicant_id IS NOT NULL OR (source = 'web_form' AND signup_name IS NULL)",
        ),
    ).scalar_one()
    if linked:
        raise RuntimeError(
            f"{_CONSENTS} holds {linked} answers sent through tenants' own sign-up links; "
            "downgrading would forget whose they are. Keep this revision, or move those "
            "rows elsewhere first.",
        )
    op.execute("DELETE FROM applicant_events WHERE event_type = 'contact_phone_changed'")
    op.drop_constraint(_EVENT_CHECK, "applicant_events", type_="check")
    op.create_check_constraint(
        _EVENT_CHECK, "applicant_events", f"event_type IN ({_PREVIOUS_EVENT_TYPES})",
    )

    op.drop_constraint(_FIELDS_CHECK, _CONSENTS, type_="check")
    op.create_check_constraint(_FIELDS_CHECK, _CONSENTS, _PREVIOUS_FIELDS_CHECK_SQL)
    op.drop_index(_CONSENT_APPLICANT_INDEX, table_name=_CONSENTS)
    op.drop_constraint(_CONSENT_APPLICANT_FK, _CONSENTS, type_="foreignkey")
    op.drop_column(_CONSENTS, "applicant_id")

    op.drop_table(_LINKS)
