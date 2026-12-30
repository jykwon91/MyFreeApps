"""Conformance: models and CHECK constraints match migrations, encrypted columns are masked in the audit log, usage counters migrate as modelled."""
from __future__ import annotations

import ast
from typing import Any

import pytest

from tests.check_constraint_test_checks import checks_the_migrated_database
from tests.models_match_migrations_test_checks import compares_models_with_migrations
from tests.audit_config_source import audit_config_names
from tests.migrated_table import migrated_table
from tests.conformance_support import _ALL_APPS, _REPO_ROOT, _SCAFFOLD_BACKEND


def _audit_registry(app: str, suffix: str) -> set[str]:
    """String names in ``apps/<app>/backend/app/core/audit.py``'s ``*<suffix>`` frozenset."""
    return audit_config_names(_REPO_ROOT / "apps" / app / "backend" / "app" / "core" / "audit.py", suffix)


def _is_encrypted_string_column(value: ast.expr | None) -> bool:
    if not (isinstance(value, ast.Call) and getattr(value.func, "id", None) == "mapped_column"):
        return False
    first = value.args[0] if value.args else None
    return isinstance(first, ast.Call) and getattr(first.func, "id", None) == "EncryptedString"


def _encrypted_columns(app: str) -> list[tuple[str, str]]:
    """(table, attribute) for every ``mapped_column(EncryptedString(...))`` in the app's models."""
    columns: list[tuple[str, str]] = []
    models = _REPO_ROOT / "apps" / app / "backend" / "app" / "models"
    for path in sorted(models.rglob("*.py")):
        for cls in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            if not isinstance(cls, ast.ClassDef):
                continue
            table = next(
                (
                    s.value.value for s in cls.body
                    if isinstance(s, ast.Assign)
                    and any(isinstance(t, ast.Name) and t.id == "__tablename__" for t in s.targets)
                    and isinstance(s.value, ast.Constant)
                ),
                cls.name,
            )
            for stmt in cls.body:
                if (
                    isinstance(stmt, ast.AnnAssign)
                    and isinstance(stmt.target, ast.Name)
                    and _is_encrypted_string_column(stmt.value)
                ):
                    columns.append((table, stmt.target.id))
    return columns


class TestEncryptedColumnsMaskedInAuditLog:
    """The audit listener copies the DECRYPTED attribute value into audit_logs,
    so every EncryptedString column must be a sensitive (masked) field. MLT's
    tutor transcripts were copied in cleartext before this check. The same rule
    fails app boot via platform_shared.core.audit.verify_audit_config;
    this catches it in CI.
    """

    @pytest.mark.parametrize("app", _ALL_APPS)
    def test_every_encrypted_column_is_masked(self, app: str) -> None:
        masked = _audit_registry(app, "_SENSITIVE_FIELDS") | _audit_registry(app, "_SKIP_FIELDS")
        skipped_tables = _audit_registry(app, "_SKIP_TABLES")
        unmasked = [
            f"{table}.{attr}" for table, attr in _encrypted_columns(app)
            if attr not in masked and table not in skipped_tables
        ]
        assert not unmasked, (
            f"apps/{app}: EncryptedString columns {unmasked} would be copied into "
            "audit_logs as cleartext. Add them to the sensitive fields in "
            f"apps/{app}/backend/app/core/audit.py."
        )

    def test_finds_the_encrypted_columns(self) -> None:
        # Guards the parser: an AST change that finds nothing would pass vacuously.
        assert ("tutor_turn", "learner_text") in _encrypted_columns("mylanguagetutor")
        assert ("inquiries", "inquirer_email") in _encrypted_columns("mybookkeeper")


class TestCheckConstraintsMatchMigrations:
    """Every app's suite compares the CHECKs its models declare with its migrated database, in both directions.

    Alembic's own comparison ignores what a CHECK says. The comparison needs the app's own models and
    database, so it runs in each app's ``tests/test_check_constraints_match_migrations.py``; this checks that
    file is there and calls ``assert_checks_match_database`` on ``migrated_database_url(...)``.
    """

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS] + [_SCAFFOLD_BACKEND],
        ids=[*_ALL_APPS, "scaffold"],
    )
    def test_every_backend_compares_its_check_constraints(self, backend: tuple[str, ...]) -> None:
        path = _REPO_ROOT.joinpath(*backend, "tests", "test_check_constraints_match_migrations.py")
        assert path.is_file() and checks_the_migrated_database(path.read_text(encoding="utf-8")), (
            f"{'/'.join(backend)}/tests/test_check_constraints_match_migrations.py must have a test calling "
            "assert_checks_match_database(Base.metadata, migrated_database_url(...)) "
            "(from platform_shared.testing.check_constraint_drift and .migrated_database)"
        )


# An app that can't compare yet, with why. Remove its entry when its test lands.
_MODELS_NOT_YET_COMPARED = {
    "mybookkeeper": (
        "its models differ from the migrated database in ~50 places (indexes, nullability, EncryptedString "
        "columns reflected as TEXT), which need fixing first"
    ),
}


class TestModelsMatchMigrations:
    """Every backend's suite compares its models' tables with its migrated database.

    ``assert_models_match_migrations`` needs the app's own models and database, so it runs in each app's
    ``tests/test_models_match_migrations.py``; this checks that file is there and calls it. It leaves
    ``compare_server_default`` off: turned on, the shared models (users, auth_events, audit_logs) report
    default-expression text that isn't a schema difference.
    """

    @pytest.mark.parametrize(
        "backend",
        [("apps", app, "backend") for app in _ALL_APPS if app not in _MODELS_NOT_YET_COMPARED] + [_SCAFFOLD_BACKEND],
        ids=[*(app for app in _ALL_APPS if app not in _MODELS_NOT_YET_COMPARED), "scaffold"],
    )
    def test_every_backend_compares_its_models(self, backend: tuple[str, ...]) -> None:
        path = _REPO_ROOT.joinpath(*backend, "tests", "test_models_match_migrations.py")
        assert path.is_file() and compares_models_with_migrations(path.read_text(encoding="utf-8")), (
            f"{'/'.join(backend)}/tests/test_models_match_migrations.py must have a test calling "
            "assert_models_match_migrations(db_engine, Base.metadata) "
            "(from platform_shared.testing.models_match_migrations)"
        )

    @pytest.mark.parametrize("app", sorted(_MODELS_NOT_YET_COMPARED))
    def test_an_exempt_backend_has_not_got_its_test_yet(self, app: str) -> None:
        assert app in _ALL_APPS
        path = _REPO_ROOT / "apps" / app / "backend" / "tests" / "test_models_match_migrations.py"
        assert not (path.is_file() and compares_models_with_migrations(path.read_text(encoding="utf-8"))), (
            f"{app} is in _MODELS_NOT_YET_COMPARED but now has a working tests/test_models_match_migrations.py. "
            f"Drop {app} from _MODELS_NOT_YET_COMPARED."
        )


def _apps_using_the_daily_usage_counter() -> list[str]:
    return [
        app for app in _ALL_APPS
        if "DailyUsageCounter" in (_REPO_ROOT / "apps" / app / "backend" / "app" / "models" / "__init__.py")
        .read_text(encoding="utf-8")
    ]


@pytest.mark.parametrize("app", _apps_using_the_daily_usage_counter())
def test_an_apps_daily_usage_counters_table_is_migrated_as_the_shared_model_declares_it(app: str) -> None:
    """The shared model is opt-in: each app that imports it provisions the table itself, and must match it."""
    from platform_shared.db.models.daily_usage_counter import DailyUsageCounter
    from sqlalchemy.dialects import postgresql

    model = DailyUsageCounter.__table__
    migrated = migrated_table(_REPO_ROOT / "apps" / app / "backend", model.name)
    assert migrated is not None, f"{app} imports DailyUsageCounter but no migration creates {model.name}"

    def shape(table: Any) -> dict[str, tuple[str, bool]]:
        return {
            column.name: (column.type.compile(dialect=postgresql.dialect()), column.nullable)
            for column in table.columns
        }

    assert shape(migrated) == shape(model), f"{app}: {model.name} columns differ from the shared model"
    assert [c.name for c in migrated.primary_key.columns] == [c.name for c in model.primary_key.columns]
