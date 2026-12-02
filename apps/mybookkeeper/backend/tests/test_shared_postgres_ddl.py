"""No test changes the schema of the shared Postgres test database.

The split-consistency migration tests once dropped triggers on the shared
``MBK_TEST_POSTGRES_URL`` database, and parallel CI deadlocked with another
worker's teardown. DDL belongs in a private database (``private_postgres_database``).
"""
from pathlib import Path

import pytest

from tests.shared_postgres_ddl import shared_database_ddl

TESTS_DIR = Path(__file__).resolve().parent
# These two spell out the patterns they look for.
_SCANNER_FILES = {Path(__file__).resolve(), TESTS_DIR / "shared_postgres_ddl.py"}

_SHARED = 'from tests.transaction_postgres_support import POSTGRES_URL, open_workspace\n'
_PRIVATE = 'from tests.private_postgres_database import migrated_private_database\n'
_DOWNGRADE = 'await connection.run_sync(_run_in_migration_context, migration.downgrade)\n'


def test_no_test_file_runs_ddl_on_the_shared_postgres_database() -> None:
    offenders = {
        str(path.relative_to(TESTS_DIR)): found
        for path in sorted(TESTS_DIR.rglob("*.py"))
        if path.resolve() not in _SCANNER_FILES
        and (found := shared_database_ddl(path.read_text(encoding="utf-8")))
    }
    assert offenders == {}, (
        "These tests change the schema of the shared Postgres test database, which deadlocks with "
        "the other xdist workers; run that part in tests/private_postgres_database.py's database: "
        f"{offenders}"
    )


@pytest.mark.parametrize(
    ("source", "expected"),
    [
        # The shared database: every kind of DDL counts.
        (_SHARED + _DOWNGRADE, ["a migration's upgrade or downgrade"]),
        (_SHARED + "await connection.run_sync(_step, migration.upgrade)\n", ["a migration's upgrade or downgrade"]),
        (_SHARED + 'text("DROP TRIGGER IF EXISTS trg ON transactions")\n', ["CREATE/DROP TRIGGER"]),
        (_SHARED + 'text("create constraint trigger trg after update on t")\n', ["CREATE/DROP TRIGGER"]),
        (_SHARED + 'text("ALTER TABLE transactions DISABLE TRIGGER ALL")\n', ["ALTER TABLE"]),
        (_SHARED + 'text("CREATE UNIQUE INDEX ix ON t (a)")\n', ["CREATE/DROP INDEX"]),
        (_SHARED + 'text("DROP INDEX ix")\n', ["CREATE/DROP INDEX"]),
        (_SHARED + 'text("TRUNCATE transactions")\n', ["TRUNCATE"]),
        (_SHARED + 'text("LOCK TABLE transactions")\n', ["LOCK TABLE in SHARE mode or stronger"]),
        (_SHARED + 'text("LOCK TABLE t IN SHARE MODE")\n', ["LOCK TABLE in SHARE mode or stronger"]),
        (_SHARED + 'text("LOCK TABLE t IN SHARE ROW EXCLUSIVE MODE")\n', ["LOCK TABLE in SHARE mode or stronger"]),
        (_SHARED + 'text("LOCK TABLE t IN ACCESS EXCLUSIVE MODE")\n', ["LOCK TABLE in SHARE mode or stronger"]),
        # The env var or the URL name alone marks the shared database too.
        ('os.environ.get("MBK_TEST_POSTGRES_URL")\n' + _DOWNGRADE, ["a migration's upgrade or downgrade"]),
        ("engine = create_async_engine(POSTGRES_URL)\n" + _DOWNGRADE, ["a migration's upgrade or downgrade"]),
        # Locks that let other workers keep writing.
        (_SHARED + 'text("LOCK TABLE transactions IN ROW EXCLUSIVE MODE")\n', []),
        (_SHARED + 'text("LOCK TABLE t IN ACCESS SHARE MODE")\n', []),
        (_SHARED + 'text("LOCK TABLE t IN SHARE UPDATE EXCLUSIVE MODE")\n', []),
        # Plain reads and writes on the shared database.
        (_SHARED + 'text("SELECT tgname FROM pg_trigger")\ndb.execute(delete(Organization))\n', []),
        # A private database: its DDL harms no one.
        (_SHARED + _PRIVATE + _DOWNGRADE, []),
        # No Postgres at all (the SQLite migration tests).
        ('engine = sa.create_engine("sqlite://")\n' + _DOWNGRADE, []),
    ],
)
def test_what_counts_as_ddl_on_the_shared_database(source: str, expected: list[str]) -> None:
    assert shared_database_ddl(source) == expected
