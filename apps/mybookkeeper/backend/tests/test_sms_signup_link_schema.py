"""Tenants' own sign-up links: the model's rules and the migration's.

The suite builds its schema from the models with ``create_all``, so the
model's checks and unique index are exercised on SQLite here. The migration
is run against a mocked ``op`` and held to the model's exact CHECK SQL and
event types, so the two can't drift apart; it was also run up, down and up
again on a throwaway Postgres 18 cluster.
"""
from __future__ import annotations

import datetime as _dt
import importlib.util
import uuid
from pathlib import Path
from types import ModuleType
from unittest.mock import MagicMock, patch

import pytest
from sqlalchemy import CheckConstraint
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.applicant_enums import APPLICANT_EVENT_TYPES_SQL
from app.core.security import phone_lookup_hash
from app.core.sms_consent_constants import SMS_CONSENT_TEXT, SMS_CONSENT_VERSION
from app.models.applicants.applicant_event import ApplicantEvent
from app.models.rent.sms_consent import SmsConsent
from app.models.rent.sms_signup_link import SmsSignupLink

MIGRATION_FILE = (
    Path(__file__).resolve().parent.parent
    / "alembic" / "versions" / "smslink261204_add_sms_signup_links.py"
)
_NOW = _dt.datetime(2026, 12, 4, 12, 0, tzinfo=_dt.timezone.utc)
_PHONE = "+17135550100"


def _link(**overrides: object) -> SmsSignupLink:
    fields: dict[str, object] = {
        "organization_id": uuid.uuid4(),
        "user_id": uuid.uuid4(),
        "applicant_id": uuid.uuid4(),
        "token_hash": "a" * 64,
        "created_at": _NOW,
        "expires_at": _NOW + _dt.timedelta(days=30),
    }
    fields.update(overrides)
    return SmsSignupLink(**fields)


class TestModelRules:
    @pytest.mark.asyncio
    async def test_a_link_is_allowed(self, db: AsyncSession) -> None:
        db.add(_link())
        await db.flush()

    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        "row",
        [_link(token_hash="short"), _link(expires_at=_NOW)],
        ids=["short_code", "expires_when_made"],
    )
    async def test_refused(self, db: AsyncSession, row: SmsSignupLink) -> None:
        db.add(row)
        with pytest.raises(IntegrityError):
            await db.flush()
        await db.rollback()

    @pytest.mark.asyncio
    async def test_one_row_per_code(self, db: AsyncSession) -> None:
        db.add(_link())
        await db.flush()
        db.add(_link())
        with pytest.raises(IntegrityError):
            await db.flush()
        await db.rollback()

    @pytest.mark.asyncio
    async def test_an_answer_through_a_link_has_a_tenant_and_no_name(self, db: AsyncSession) -> None:
        db.add(
            SmsConsent(
                signup_phone=_PHONE,
                phone_hash=phone_lookup_hash(_PHONE),
                consented=True,
                source="web_form",
                applicant_id=uuid.uuid4(),
                consent_version=SMS_CONSENT_VERSION,
                consent_text=SMS_CONSENT_TEXT,
            ),
        )
        await db.flush()


@pytest.fixture(scope="module")
def migration() -> ModuleType:
    spec = importlib.util.spec_from_file_location(MIGRATION_FILE.stem, MIGRATION_FILE)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _run(migration: ModuleType, step: str, *, linked: int = 0) -> MagicMock:
    op = MagicMock()
    op.get_bind.return_value.dialect.name = "postgresql"
    op.get_bind.return_value.execute.return_value.scalar_one.return_value = linked
    with patch.object(migration, "op", op):
        getattr(migration, step)()
    return op


def _model_check(table, name: str) -> str:
    [check] = [
        constraint for constraint in table.constraints
        if isinstance(constraint, CheckConstraint) and constraint.name == name
    ]
    return str(check.sqltext)


class TestMigration:
    def test_chains_after_the_sign_up_source(self, migration: ModuleType) -> None:
        assert (migration.revision, migration.down_revision) == (
            "smslink261204", "smsconsentsrc261203",
        )

    def test_its_checks_are_the_models(self, migration: ModuleType) -> None:
        upgrade = _run(migration, "upgrade")
        checks = {
            call.args[0]: call.args[2] for call in upgrade.create_check_constraint.call_args_list
        }
        assert checks["chk_sms_consents_source_fields"] == _model_check(
            SmsConsent.__table__, "chk_sms_consents_source_fields",
        )
        # The model writes it as ``IN (...)`` from the tuple; the migration lists the values.
        assert checks["chk_applicant_event_type"].replace(" ", "") == _model_check(
            ApplicantEvent.__table__, "chk_applicant_event_type",
        ).replace(" ", "")
        assert f"event_type IN {APPLICANT_EVENT_TYPES_SQL}".replace(" ", "") == checks[
            "chk_applicant_event_type"
        ].replace(" ", "")
        [table_call] = upgrade.create_table.call_args_list
        table_checks = {
            arg.name: str(arg.sqltext) for arg in table_call.args if isinstance(arg, CheckConstraint)
        }
        assert table_checks == {
            name: _model_check(SmsSignupLink.__table__, name)
            for name in ("chk_sms_signup_links_token_hash_length", "chk_sms_signup_links_expiry")
        }

    def test_its_indexes_are_the_models(self, migration: ModuleType) -> None:
        made = {
            call.args[0]: (call.args[2], call.kwargs.get("unique", False))
            for call in _run(migration, "upgrade").create_index.call_args_list
        }
        model = {
            index.name: ([column.name for column in index.columns], bool(index.unique))
            for table in (SmsSignupLink.__table__, SmsConsent.__table__)
            for index in table.indexes
            if index.name in made
        }
        assert made == model
        assert len(made) == 5

    def test_the_tenant_on_an_answer_is_cleared_with_the_tenant(self, migration: ModuleType) -> None:
        [call] = _run(migration, "upgrade").create_foreign_key.call_args_list
        assert call.args[1:5] == ("sms_consents", "applicants", ["applicant_id"], ["id"])
        assert call.kwargs["ondelete"] == "SET NULL"
        [fk] = SmsConsent.__table__.c.applicant_id.foreign_keys
        assert fk.ondelete == "SET NULL"

    def test_downgrade_with_no_linked_answers_undoes_it(self, migration: ModuleType) -> None:
        op = _run(migration, "downgrade")
        op.drop_table.assert_called_once_with("sms_signup_links")
        assert [call.args[1] for call in op.drop_column.call_args_list] == ["applicant_id"]

    def test_downgrade_refuses_while_linked_answers_are_kept(self, migration: ModuleType) -> None:
        with pytest.raises(RuntimeError, match="3 answers"):
            _run(migration, "downgrade", linked=3)
