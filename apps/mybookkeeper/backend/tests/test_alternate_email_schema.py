"""The alternate email's migration and the models can't drift apart.

The suite builds its schema from the models with ``create_all``, so the
migration is run against a mocked ``op`` and held to the model's CHECK SQL and
unique key. It was also run up, down and up again on a throwaway Postgres 18
cluster.
"""
from __future__ import annotations

import importlib.util
from pathlib import Path
from types import ModuleType
from unittest.mock import MagicMock, patch

import pytest
from sqlalchemy import CheckConstraint, UniqueConstraint

from app.core.applicant_enums import APPLICANT_EVENT_TYPES_SQL
from app.models.applicants.applicant import Applicant
from app.models.rent.rent_reminder_send import RentReminderSend

MIGRATION_FILE = (
    Path(__file__).resolve().parent.parent
    / "alembic" / "versions" / "altemail261204_add_tenant_alternate_email.py"
)
_SENDS = RentReminderSend.__table__


@pytest.fixture(scope="module")
def migration() -> ModuleType:
    spec = importlib.util.spec_from_file_location(MIGRATION_FILE.stem, MIGRATION_FILE)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _run(migration: ModuleType, step: str) -> MagicMock:
    op = MagicMock()
    with patch.object(migration, "op", op):
        getattr(migration, step)()
    return op


def _squashed(sql: object) -> str:
    return str(sql).replace(" ", "")


def _model_check(name: str) -> str:
    [check] = [
        constraint for constraint in _SENDS.constraints
        if isinstance(constraint, CheckConstraint) and constraint.name == name
    ]
    return _squashed(check.sqltext)


def test_chains_after_the_kept_overpayments(migration: ModuleType) -> None:
    assert (migration.revision, migration.down_revision) == ("altemail261204", "rentkeepover261204")


def test_its_checks_are_the_models(migration: ModuleType) -> None:
    checks = {
        call.args[0]: _squashed(call.args[2])
        for call in _run(migration, "upgrade").create_check_constraint.call_args_list
    }

    assert checks.pop("chk_applicant_event_type") == _squashed(f"event_type IN {APPLICANT_EVENT_TYPES_SQL}")
    assert checks == {
        name: _model_check(name)
        for name in ("chk_rent_reminder_send_address_slot", "chk_rent_reminder_send_alternate_email_only")
    }


def test_its_one_send_key_is_the_models(migration: ModuleType) -> None:
    [made] = _run(migration, "upgrade").create_unique_constraint.call_args_list
    [model] = [c for c in _SENDS.constraints if isinstance(c, UniqueConstraint)]

    assert (made.args[0], made.args[2]) == (model.name, [column.name for column in model.columns])


def test_its_columns_are_the_models(migration: ModuleType) -> None:
    added = {
        call.args[1].name: call.args[1] for call in _run(migration, "upgrade").add_column.call_args_list
    }

    assert added["alternate_contact_email"].nullable
    assert Applicant.__table__.c.alternate_contact_email.nullable
    slot = added["address_slot"]
    assert (slot.nullable, slot.type.length, slot.server_default.arg) == (
        False, _SENDS.c.address_slot.type.length, _SENDS.c.address_slot.server_default.arg,
    )


def test_downgrade_drops_the_alternate_sends_before_narrowing_the_key(migration: ModuleType) -> None:
    op = _run(migration, "downgrade")
    names = [name for name, _args, _kwargs in op.method_calls]

    assert names.index("execute") < names.index("create_unique_constraint")
    assert [call.args[1] for call in op.drop_column.call_args_list] == [
        "address_slot", "alternate_contact_email",
    ]
