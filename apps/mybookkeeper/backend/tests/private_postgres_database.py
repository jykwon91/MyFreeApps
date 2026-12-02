"""A database of its own, migrated to head, for a Postgres test that changes the schema.

DDL locks the tables it changes ``ACCESS EXCLUSIVE`` until its transaction
ends, even when that transaction is rolled back. On the shared
``MBK_TEST_POSTGRES_URL`` database the other xdist workers write the same tables
at the same moment, so a test that drops a trigger on ``transactions`` waits on,
or deadlocks with, another worker's delete cascading through it. Such a test
runs here instead: a database created on the same server, migrated with
``alembic upgrade head`` as CI migrates the shared one, and dropped on exit.
The role in the URL needs ``CREATEDB``. ``test_shared_postgres_ddl`` fails a
test file that runs DDL on the shared database instead; a file that uses this
database is listed in ``shared_postgres_ddl``'s exemptions.

A test run killed outright (SIGKILL, a closed terminal) leaves its database
behind. Nothing drops those automatically; list them on that server with::

    SELECT datname FROM pg_database WHERE datname LIKE 'mbk\\_ddl\\_test\\_%';

and, once no test run is using them, drop each with
``DROP DATABASE "<datname>" WITH (FORCE);``.
"""
import os
import subprocess
import sys
import uuid
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

BACKEND_DIR = Path(__file__).resolve().parents[1]
MIGRATION_TIMEOUT_SECONDS = 120


def _captured(output: bytes | str | None) -> str:
    # On a timeout POSIX hands back the raw bytes read so far, even with text=True.
    return output.decode(errors="replace") if isinstance(output, bytes) else output or ""


def _upgrade_to_head(url: str) -> None:
    # A subprocess, as the deploy runs it: alembic/env.py reads the URL from the
    # app's settings and runs its own event loop.
    try:
        migrated = subprocess.run(
            [sys.executable, "-m", "alembic", "upgrade", "head"],
            cwd=BACKEND_DIR, env={**os.environ, "DATABASE_URL": url},
            capture_output=True, text=True, check=False, timeout=MIGRATION_TIMEOUT_SECONDS,
        )
    except subprocess.TimeoutExpired as stuck:
        raise RuntimeError(
            f"alembic upgrade head did not finish on the private test database within "
            f"{MIGRATION_TIMEOUT_SECONDS}s:\n{_captured(stuck.stdout)}\n{_captured(stuck.stderr)}"
        ) from stuck
    if migrated.returncode != 0:
        raise RuntimeError(
            f"alembic upgrade head failed on the private test database:\n{migrated.stdout}\n{migrated.stderr}"
        )


@contextmanager
def migrated_private_database(shared_url: str) -> Iterator[str]:
    """Yield the asyncpg URL of a new database on ``shared_url``'s server, migrated to head."""
    shared = make_url(shared_url)
    name = f"mbk_ddl_test_{uuid.uuid4().hex}"
    # The shared URL's query options are asyncpg's, which psycopg2 refuses.
    admin = create_engine(shared.set(drivername="postgresql+psycopg2", query={}), isolation_level="AUTOCOMMIT")
    try:
        with admin.connect() as connection:
            connection.execute(text(f'CREATE DATABASE "{name}"'))
        try:
            url = shared.set(database=name).render_as_string(hide_password=False)
            _upgrade_to_head(url)
            yield url
        finally:
            with admin.connect() as connection:
                # Only the database created above; FORCE ends any session a failed test left open in it.
                connection.execute(text(f'DROP DATABASE "{name}" WITH (FORCE)'))
    finally:
        admin.dispose()
