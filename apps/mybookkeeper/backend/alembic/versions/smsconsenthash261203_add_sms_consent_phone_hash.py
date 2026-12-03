"""Give each text sign-up a lookup code for its number

A rent reminder text now goes out only when the newest ``sms_consents`` row
for the tenant's number says yes. Numbers are encrypted with a random IV, so
each row gets ``phone_hash``: a keyed HMAC-SHA256 of the E.164 number
(``app.core.security.phone_lookup_hash``), found by an index on
(``phone_hash``, ``created_at``).

Existing rows are filled in here: each number is decrypted with the app's PII
key and hashed with the app's lookup key, so this needs the app's
ENCRYPTION_KEY, as the app does. A row whose number can't be decrypted or
isn't a number stops the migration rather than being left unmatched; the
sign-up page has only ever stored E.164 numbers. The column is NOT NULL after
the fill.

The table takes an exclusive lock for the add, fill and index. It holds a few
rows per tenant, and the public sign-up waits rather than failing.

Downgrade drops the index, the check and the column; the numbers themselves
are untouched.

Revision ID: smsconsenthash261203
Revises: rentremtwilio261123
Create Date: 2026-12-03
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.engine import Connection
from platform_shared.services.phone_number import to_e164

from app.core.security import decrypt_pii, phone_lookup_hash

revision: str = "smsconsenthash261203"
down_revision: str | None = "rentremtwilio261123"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_TABLE = "sms_consents"
_COLUMN = "phone_hash"
_HASH_LENGTH = 64
_INDEX = "ix_sms_consents_phone_hash_created_at"
_LENGTH_CHECK = "chk_sms_consents_phone_hash_length"


def _set_lock_timeout() -> None:
    if op.get_bind().dialect.name == "postgresql":
        op.execute("SET LOCAL lock_timeout = '5s'")


def backfill(bind: Connection) -> None:
    """Set every row's ``phone_hash`` from its decrypted number."""
    rows = bind.execute(sa.text(f"SELECT id, signup_phone FROM {_TABLE}")).all()
    for row in rows:
        e164 = to_e164(decrypt_pii(row.signup_phone))
        if e164 is None:
            raise RuntimeError(f"sms_consents row {row.id} holds no readable phone number")
        bind.execute(
            sa.text(f"UPDATE {_TABLE} SET {_COLUMN} = :code WHERE id = :id"),
            {"code": phone_lookup_hash(e164), "id": row.id},
        )


def upgrade() -> None:
    _set_lock_timeout()
    op.add_column(_TABLE, sa.Column(_COLUMN, sa.String(_HASH_LENGTH), nullable=True))
    backfill(op.get_bind())
    op.alter_column(_TABLE, _COLUMN, nullable=False)
    op.create_check_constraint(_LENGTH_CHECK, _TABLE, f"length({_COLUMN}) = {_HASH_LENGTH}")
    op.create_index(_INDEX, _TABLE, [_COLUMN, "created_at"])


def downgrade() -> None:
    _set_lock_timeout()
    op.drop_index(_INDEX, table_name=_TABLE)
    op.drop_constraint(_LENGTH_CHECK, _TABLE, type_="check")
    op.drop_column(_TABLE, _COLUMN)
