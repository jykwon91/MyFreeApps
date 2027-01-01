"""MBK's :class:`EncryptedString` for the columns its migrations created as ``TEXT``.

Most of MBK's PII migrations declared the ciphertext column ``sa.Text()``, a few
``sa.String()``. In Postgres the two store and behave the same, but they are different
types to alembic, so a model must name the one its column has: ``EncryptedString``
renders ``VARCHAR``, this renders ``TEXT``. Encryption is identical.
"""
from __future__ import annotations

from sqlalchemy import Text

from app.core.encrypted_string_type import EncryptedString


class EncryptedText(EncryptedString):
    impl = Text
    cache_ok = True
