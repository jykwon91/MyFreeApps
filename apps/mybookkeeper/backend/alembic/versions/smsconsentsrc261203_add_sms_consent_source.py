"""Record where each text sign-up came from, so STOP and START replies can be kept

A tenant's STOP or START texted to the reminder number is now kept in
``sms_consents`` beside the sign-up page's answers, as a ``text_reply`` row.
Such a row has only what the text carries: the number (encrypted), its lookup
code, the choice, and Twilio's MessageSid. So:

- ``source`` (``web_form`` or ``text_reply``) is added. Existing rows are all
  sign-up page submissions and get ``web_form`` from the server default, which
  stays so an insert that leaves it out (the previous release's sign-up code)
  is still a web form row.
- ``provider_message_id`` (the MessageSid) is added, with a partial unique
  index, so Twilio sending the same text twice records it once.
- ``signup_name``, ``consent_version`` and ``consent_text`` may be NULL. A
  check keeps them required on web form rows and absent on text replies.

The table takes an exclusive lock for a moment; it holds a few rows per
tenant, and the public sign-up waits rather than failing.

Downgrade refuses while any text reply is stored: dropping them would forget
tenants' STOPs, and the columns can't go back to NOT NULL with them in place.

Revision ID: smsconsentsrc261203
Revises: rentremphonehash261123
Create Date: 2026-12-03
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "smsconsentsrc261203"
down_revision: str | None = "rentremphonehash261123"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_TABLE = "sms_consents"
_SOURCE_CHECK = "chk_sms_consents_source"
_FIELDS_CHECK = "chk_sms_consents_source_fields"
_SID_INDEX = "uq_sms_consents_provider_message_id"
_OPTIONAL_FOR_TEXT_REPLIES = (
    ("signup_name", sa.Text()),
    ("consent_version", sa.String(32)),
    ("consent_text", sa.Text()),
)
# Frozen copies of the model's checks as of this revision.
SOURCE_CHECK_SQL = "source IN ('web_form', 'text_reply')"
FIELDS_CHECK_SQL = (
    "(source = 'web_form' AND signup_name IS NOT NULL AND consent_version IS NOT NULL"
    " AND consent_text IS NOT NULL AND provider_message_id IS NULL)"
    " OR (source = 'text_reply' AND signup_name IS NULL AND consent_version IS NULL"
    " AND consent_text IS NULL AND client_ip IS NULL AND user_agent IS NULL"
    " AND provider_message_id IS NOT NULL)"
)


def _set_lock_timeout() -> None:
    if op.get_bind().dialect.name == "postgresql":
        op.execute("SET LOCAL lock_timeout = '5s'")


def upgrade() -> None:
    _set_lock_timeout()
    op.add_column(
        _TABLE,
        sa.Column("source", sa.String(16), nullable=False, server_default="web_form"),
    )
    op.add_column(_TABLE, sa.Column("provider_message_id", sa.String(64), nullable=True))
    for column, type_ in _OPTIONAL_FOR_TEXT_REPLIES:
        op.alter_column(_TABLE, column, existing_type=type_, nullable=True)
    op.create_check_constraint(_SOURCE_CHECK, _TABLE, SOURCE_CHECK_SQL)
    op.create_check_constraint(_FIELDS_CHECK, _TABLE, FIELDS_CHECK_SQL)
    op.create_index(
        _SID_INDEX,
        _TABLE,
        ["provider_message_id"],
        unique=True,
        postgresql_where=sa.text("provider_message_id IS NOT NULL"),
    )


def downgrade() -> None:
    _set_lock_timeout()
    text_replies = op.get_bind().execute(
        sa.text(f"SELECT count(*) FROM {_TABLE} WHERE source <> 'web_form'"),
    ).scalar_one()
    if text_replies:
        raise RuntimeError(
            f"{_TABLE} holds {text_replies} STOP/START text replies; downgrading would "
            "drop them. Keep this revision, or move those rows elsewhere first.",
        )
    op.drop_index(_SID_INDEX, table_name=_TABLE)
    op.drop_constraint(_FIELDS_CHECK, _TABLE, type_="check")
    op.drop_constraint(_SOURCE_CHECK, _TABLE, type_="check")
    for column, type_ in _OPTIONAL_FOR_TEXT_REPLIES:
        op.alter_column(_TABLE, column, existing_type=type_, nullable=False)
    op.drop_column(_TABLE, "provider_message_id")
    op.drop_column(_TABLE, "source")
