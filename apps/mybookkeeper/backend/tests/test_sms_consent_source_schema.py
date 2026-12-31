"""Where a text sign-up came from: the model's rules and the migration's.

The suite builds its schema from the models with ``create_all``, so the
model's checks and unique index are exercised on SQLite here. The migration
is run against a mocked ``op`` and held to the CHECK SQL the next revision
(``smslink261204``) replaces, so the two can't drift apart; it was also run
up, down and up again on a throwaway Postgres 18 cluster.
"""
from __future__ import annotations

import importlib.util
import uuid
from pathlib import Path
from types import ModuleType
from unittest.mock import MagicMock, patch

import pytest
from sqlalchemy import CheckConstraint
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import phone_lookup_hash
from app.core.sms_consent_constants import SMS_CONSENT_TEXT, SMS_CONSENT_VERSION
from app.models.rent.sms_consent import SmsConsent

_VERSIONS = Path(__file__).resolve().parent.parent / "alembic" / "versions"
MIGRATION_FILE = _VERSIONS / "smsconsentsrc261203_add_sms_consent_source.py"
NEXT_MIGRATION_FILE = _VERSIONS / "smslink261204_add_sms_signup_links.py"
_TABLE = SmsConsent.__table__
_PHONE = "+17135550100"
_SID = "SM" + "c" * 32


def _web_form(**overrides: object) -> SmsConsent:
    fields: dict[str, object] = {
        "signup_name": "Alex Sample",
        "signup_phone": _PHONE,
        "phone_hash": phone_lookup_hash(_PHONE),
        "consented": True,
        "source": "web_form",
        "consent_version": SMS_CONSENT_VERSION,
        "consent_text": SMS_CONSENT_TEXT,
        "client_ip": "203.0.113.7",
        "user_agent": "browser",
    }
    fields.update(overrides)
    return SmsConsent(**fields)


def _text_reply(**overrides: object) -> SmsConsent:
    fields: dict[str, object] = {
        "signup_phone": _PHONE,
        "phone_hash": phone_lookup_hash(_PHONE),
        "consented": False,
        "source": "text_reply",
        "provider_message_id": _SID,
    }
    fields.update(overrides)
    return SmsConsent(**fields)


class TestModelRules:
    @pytest.mark.asyncio
    async def test_a_web_form_row_and_a_text_reply_are_allowed(self, db: AsyncSession) -> None:
        db.add_all([_web_form(), _text_reply()])
        await db.flush()

    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        "row",
        [
            _web_form(consent_version=None),
            _web_form(consent_text=None),
            _web_form(provider_message_id=_SID),
            _text_reply(provider_message_id=None),
            _text_reply(signup_name="Alex Sample"),
            _text_reply(consent_version=SMS_CONSENT_VERSION),
            _text_reply(consent_text=SMS_CONSENT_TEXT),
            _text_reply(client_ip="203.0.113.7"),
            _text_reply(user_agent="browser"),
            _text_reply(applicant_id=uuid.uuid4()),
            _text_reply(source="carrier"),
        ],
        ids=[
            "web_without_version", "web_without_wording", "web_with_sid",
            "reply_without_sid", "reply_with_name", "reply_with_version", "reply_with_wording",
            "reply_with_ip", "reply_with_browser", "reply_with_tenant", "unknown_source",
        ],
    )
    async def test_refused(self, db: AsyncSession, row: SmsConsent) -> None:
        db.add(row)
        with pytest.raises(IntegrityError):
            await db.flush()
        await db.rollback()

    @pytest.mark.asyncio
    async def test_one_row_per_message_sid(self, db: AsyncSession) -> None:
        db.add(_text_reply())
        await db.flush()
        db.add(_text_reply(consented=True))
        with pytest.raises(IntegrityError):
            await db.flush()
        await db.rollback()


def _load(path: Path) -> ModuleType:
    spec = importlib.util.spec_from_file_location(path.stem, path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture(scope="module")
def migration() -> ModuleType:
    return _load(MIGRATION_FILE)


def _run(migration: ModuleType, step: str, *, text_replies: int = 0) -> MagicMock:
    """Run ``upgrade`` or ``downgrade`` against a mocked Postgres ``op``; return the mock."""
    op = MagicMock()
    op.get_bind.return_value.dialect.name = "postgresql"
    op.get_bind.return_value.execute.return_value.scalar_one.return_value = text_replies
    with patch.object(migration, "op", op):
        getattr(migration, step)()
    return op


def _model_check(name: str) -> str:
    [check] = [
        constraint for constraint in _TABLE.constraints
        if isinstance(constraint, CheckConstraint) and constraint.name == name
    ]
    return str(check.sqltext)


class TestMigration:
    def test_chains_after_the_reminder_lookup_codes(self, migration: ModuleType) -> None:
        assert (migration.revision, migration.down_revision) == (
            "smsconsentsrc261203", "rentremphonehash261123",
        )

    def test_its_checks_are_the_ones_the_next_revision_replaces(self, migration: ModuleType) -> None:
        calls = {
            call.args[0]: call.args[2]
            for call in _run(migration, "upgrade").create_check_constraint.call_args_list
        }
        assert calls == {
            "chk_sms_consents_source": _model_check("chk_sms_consents_source"),
            "chk_sms_consents_source_fields": _load(NEXT_MIGRATION_FILE)._PREVIOUS_FIELDS_CHECK_SQL,
        }

    def test_existing_rows_become_web_form_rows(self, migration: ModuleType) -> None:
        source = _run(migration, "upgrade").add_column.call_args_list[0].args[1]
        assert source.name == "source"
        assert source.nullable is False
        assert source.server_default.arg == "web_form"
        assert _TABLE.c.source.server_default.arg == "web_form"

    def test_text_replies_may_leave_out_name_and_wording(self, migration: ModuleType) -> None:
        relaxed = {
            call.args[1]: call.kwargs["nullable"]
            for call in _run(migration, "upgrade").alter_column.call_args_list
        }
        assert relaxed == {"signup_name": True, "consent_version": True, "consent_text": True}
        assert all(_TABLE.c[name].nullable for name in relaxed)

    def test_the_message_sid_index_is_unique(self, migration: ModuleType) -> None:
        [call] = _run(migration, "upgrade").create_index.call_args_list
        assert call.args[:3] == ("uq_sms_consents_provider_message_id", "sms_consents", ["provider_message_id"])
        assert call.kwargs["unique"] is True
        [model_index] = [index for index in _TABLE.indexes if index.name == call.args[0]]
        assert model_index.unique is True

    def test_downgrade_with_no_text_replies_undoes_it(self, migration: ModuleType) -> None:
        op = _run(migration, "downgrade")
        assert [call.args[1] for call in op.drop_column.call_args_list] == ["provider_message_id", "source"]
        assert {call.kwargs["nullable"] for call in op.alter_column.call_args_list} == {False}

    def test_downgrade_refuses_while_text_replies_are_kept(self, migration: ModuleType) -> None:
        with pytest.raises(RuntimeError, match="2 STOP/START text replies"):
            _run(migration, "downgrade", text_replies=2)
