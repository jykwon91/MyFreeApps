"""No test changes the schema of the shared Postgres test database.

The split-consistency migration tests once dropped triggers on the shared
``MBK_TEST_POSTGRES_URL`` database, and parallel CI deadlocked with another
worker's teardown. DDL belongs in a private database (``private_postgres_database``).
"""
from pathlib import Path

import pytest

from tests.shared_postgres_ddl import LOCK_FINDING, RUNS_DDL_IN_A_PRIVATE_DATABASE, shared_database_ddl

TESTS_DIR = Path(__file__).resolve().parent
# These two spell out the patterns they look for.
_SCANNER_FILES = {Path(__file__).resolve(), TESTS_DIR / "shared_postgres_ddl.py"}

_A_TEST = "test_example_postgres.py"
_EXEMPT = "test_split_consistency_migration_postgres.py"
_SHARED = "from tests.transaction_postgres_support import POSTGRES_URL, open_workspace\n"
_DOWNGRADE = "connection.run_sync(_run_in_migration_context, migration.downgrade)\n"
_MIGRATION = "a migration's upgrade or downgrade"
_METADATA = "metadata.create_all or drop_all"


def _sql(statement: str) -> str:
    return _SHARED + f"text({statement!r})\n"


def test_no_test_file_runs_ddl_on_the_shared_postgres_database() -> None:
    offenders = {
        str(path.relative_to(TESTS_DIR)): found
        for path in sorted(TESTS_DIR.rglob("*.py"))
        if path.resolve() not in _SCANNER_FILES
        and (found := shared_database_ddl(path.name, path.read_text(encoding="utf-8")))
    }
    assert offenders == {}, (
        "These tests change the schema of the shared Postgres test database, which deadlocks with "
        "the other xdist workers; run that part in tests/private_postgres_database.py's database: "
        f"{offenders}"
    )


def test_every_exempt_file_exists() -> None:
    assert {name for name in RUNS_DDL_IN_A_PRIVATE_DATABASE if not (TESTS_DIR / name).is_file()} == set()


@pytest.mark.parametrize(
    ("filename", "source", "expected"),
    [
        # The shared database: every kind of DDL counts.
        (_A_TEST, _SHARED + _DOWNGRADE, [_MIGRATION]),
        (_A_TEST, _SHARED + "connection.run_sync(_step, migration.upgrade)\n", [_MIGRATION]),
        (_A_TEST, _SHARED + "connection.run_sync(Base.metadata.create_all)\n", [_METADATA]),
        (_A_TEST, _SHARED + "connection.run_sync(Base.metadata.drop_all)\n", [_METADATA]),
        (_A_TEST, _sql("DROP TRIGGER IF EXISTS trg ON transactions"), ["CREATE/DROP TRIGGER"]),
        (_A_TEST, _sql("create constraint trigger trg after update on t"), ["CREATE/DROP TRIGGER"]),
        (_A_TEST, _sql("CREATE OR REPLACE TRIGGER trg AFTER UPDATE ON t"), ["CREATE/DROP TRIGGER"]),
        (_A_TEST, _sql("CREATE OR REPLACE CONSTRAINT TRIGGER trg AFTER UPDATE ON t"), ["CREATE/DROP TRIGGER"]),
        (_A_TEST, _sql("ALTER TABLE transactions DISABLE TRIGGER ALL"), ["ALTER TABLE"]),
        (_A_TEST, _sql("CREATE TABLE scratch (id int)"), ["CREATE/DROP TABLE"]),
        (_A_TEST, _sql("DROP TABLE IF EXISTS scratch"), ["CREATE/DROP TABLE"]),
        (_A_TEST, _sql("CREATE UNIQUE INDEX ix ON t (a)"), ["CREATE/DROP INDEX"]),
        (_A_TEST, _sql("DROP INDEX ix"), ["CREATE/DROP INDEX"]),
        (_A_TEST, _sql("TRUNCATE transactions"), ["TRUNCATE"]),
        (_A_TEST, _sql("REINDEX TABLE transactions"), ["REINDEX"]),
        (_A_TEST, _sql("VACUUM FULL transactions"), ["VACUUM FULL"]),
        (_A_TEST, _sql("VACUUM (FULL, ANALYZE) transactions"), ["VACUUM FULL"]),
        (_A_TEST, _sql("CLUSTER transactions USING ix"), ["CLUSTER"]),
        # LOCK, with or without TABLE: no mode is ACCESS EXCLUSIVE.
        (_A_TEST, _sql("LOCK TABLE transactions"), [LOCK_FINDING]),
        (_A_TEST, _sql("LOCK transactions"), [LOCK_FINDING]),
        (_A_TEST, _sql("LOCK ONLY transactions IN EXCLUSIVE MODE"), [LOCK_FINDING]),
        (_A_TEST, _sql("LOCK transactions IN ACCESS EXCLUSIVE MODE"), [LOCK_FINDING]),
        (_A_TEST, _sql("LOCK TABLE t IN SHARE MODE"), [LOCK_FINDING]),
        (_A_TEST, _sql("LOCK TABLE t, u IN SHARE ROW EXCLUSIVE MODE"), [LOCK_FINDING]),
        (_A_TEST, _sql("BEGIN; LOCK t; COMMIT"), [LOCK_FINDING]),
        (_A_TEST, _sql("LOCK TABLE t\n    IN SHARE MODE"), [LOCK_FINDING]),
        # Adjacent literals are one string to Python, and to the scan.
        (_A_TEST, _SHARED + 'text("DROP " "TRIGGER trg ON t")\n', ["CREATE/DROP TRIGGER"]),
        # The env var or the URL name alone marks the shared database too.
        (_A_TEST, 'os.environ.get("MBK_TEST_POSTGRES_URL")\n' + _DOWNGRADE, [_MIGRATION]),
        (_A_TEST, "engine = create_async_engine(POSTGRES_URL)\n" + _DOWNGRADE, [_MIGRATION]),
        # Locks that let other workers keep writing.
        (_A_TEST, _sql("LOCK TABLE transactions IN ROW EXCLUSIVE MODE"), []),
        (_A_TEST, _sql("LOCK transactions IN ROW EXCLUSIVE MODE"), []),
        (_A_TEST, _sql("LOCK TABLE t IN ACCESS SHARE MODE"), []),
        (_A_TEST, _sql("LOCK TABLE t IN ROW SHARE MODE NOWAIT"), []),
        (_A_TEST, _sql("LOCK TABLE t\n    IN ROW EXCLUSIVE MODE"), []),
        (_A_TEST, _sql("LOCK TABLE t IN SHARE UPDATE EXCLUSIVE MODE"), []),
        # Not DDL on a shared table.
        (_A_TEST, _sql("CREATE TEMP TABLE scratch (id int)"), []),
        (_A_TEST, _sql("CREATE TEMPORARY TABLE scratch (id int)"), []),
        (_A_TEST, _sql("VACUUM ANALYZE transactions"), []),
        (_A_TEST, _sql("SELECT pg_advisory_lock(1)"), []),
        (_A_TEST, _sql("SET LOCAL lock_timeout = '5s'"), []),
        (_A_TEST, _sql("SELECT tgname FROM pg_trigger"), []),
        (_A_TEST, _SHARED + "db.execute(delete(Organization).where(Organization.id == org_id))\n", []),
        # Prose: docstrings and comments are not SQL.
        (
            _A_TEST,
            '"""Takes the lock first; the downgrade would DROP TRIGGER on the shared database."""\n'
            + _SHARED + "# LOCK TABLE transactions, then ALTER TABLE\n",
            [],
        ),
        # A listed file runs its DDL in a private database, but its LOCKs are still checked.
        (_EXEMPT, _SHARED + _DOWNGRADE + 'text("DROP TRIGGER trg ON t")\n', []),
        (_EXEMPT, _sql("LOCK TABLE transactions IN ROW EXCLUSIVE MODE"), []),
        (_EXEMPT, _sql("LOCK TABLE transactions IN ACCESS EXCLUSIVE MODE"), [LOCK_FINDING]),
        # Naming the private-database helper exempts nothing: only the list does.
        (_A_TEST, _SHARED + "from tests.private_postgres_database import migrated_private_database\n" + _DOWNGRADE,
         [_MIGRATION]),
        # No Postgres at all (the SQLite migration tests).
        (_A_TEST, 'engine = sa.create_engine("sqlite://")\n' + _DOWNGRADE, []),
    ],
)
def test_what_counts_as_ddl_on_the_shared_database(filename: str, source: str, expected: list[str]) -> None:
    assert shared_database_ddl(filename, source) == expected
