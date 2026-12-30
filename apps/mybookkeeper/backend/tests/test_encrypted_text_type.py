"""``EncryptedText`` is ``EncryptedString`` with a ``TEXT`` column: same encryption, different DDL."""
from __future__ import annotations

import dataclasses

import pytest
from platform_shared.core.audit import AuditConfigurationError, verify_audit_config
from sqlalchemy import Column, Integer, MetaData, Table
from sqlalchemy.dialects import postgresql
from sqlalchemy.schema import CreateTable

from app.core.audit import AUDIT_CONFIG
from app.core.encrypted_string_type import EncryptedString
from app.core.encrypted_text_type import EncryptedText
from app.models.inquiries.inquiry import Inquiry


def _ddl(column_type: EncryptedString) -> str:
    table = Table("t", MetaData(), Column("id", Integer, primary_key=True), Column("value", column_type))
    return str(CreateTable(table).compile(dialect=postgresql.dialect()))


def test_the_column_is_text_where_encrypted_string_is_varchar() -> None:
    assert "value TEXT" in _ddl(EncryptedText(255))
    assert "value VARCHAR" in _ddl(EncryptedString(255))


def test_it_round_trips_through_the_same_codec() -> None:
    column_type = EncryptedText(255)
    stored = column_type.process_bind_param("alice@example.com", dialect=None)  # type: ignore[arg-type]
    assert stored is not None and stored != "alice@example.com"
    assert EncryptedString(255).process_result_value(stored, dialect=None) == "alice@example.com"  # type: ignore[arg-type]


def test_the_audit_guard_refuses_an_unmasked_encrypted_text_column() -> None:
    assert isinstance(Inquiry.__table__.c.inquirer_email.type, EncryptedText)
    unmasked = dataclasses.replace(AUDIT_CONFIG, sensitive_fields=AUDIT_CONFIG.sensitive_fields - {"inquirer_email"})
    with pytest.raises(AuditConfigurationError, match="inquiries.inquirer_email"):
        verify_audit_config(unmasked)
