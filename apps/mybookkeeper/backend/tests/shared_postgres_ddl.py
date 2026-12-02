"""Find test code that changes the schema of the shared Postgres test database.

Every xdist worker writes the one ``MBK_TEST_POSTGRES_URL`` database at the same
time, so DDL there (or a table lock that blocks writers) deadlocks with them
even when its transaction is rolled back. A file that needs DDL takes a
database of its own from ``private_postgres_database``; this reports the files
that run it on the shared one instead.
"""
import re

_USES_SHARED_DATABASE = re.compile(r"MBK_TEST_POSTGRES_URL|\bPOSTGRES_URL\b|transaction_postgres_support")
_USES_PRIVATE_DATABASE = re.compile(r"\bmigrated_private_database\b")

_DDL = {
    "a migration's upgrade or downgrade": re.compile(r"\.(upgrade|downgrade)\b"),
    "CREATE/DROP TRIGGER": re.compile(r"\b(CREATE|DROP)\s+(CONSTRAINT\s+)?TRIGGER\b", re.IGNORECASE),
    "ALTER TABLE": re.compile(r"\bALTER\s+TABLE\b", re.IGNORECASE),
    "CREATE/DROP INDEX": re.compile(r"\b(CREATE|DROP)\s+(UNIQUE\s+)?INDEX\b", re.IGNORECASE),
    "TRUNCATE": re.compile(r"\bTRUNCATE\s+(TABLE\s+)?\w", re.IGNORECASE),
}
_LOCK_TABLE = re.compile(r"\bLOCK\s+TABLE\b([^\"'\n]*)", re.IGNORECASE)
# The modes that let other sessions keep writing. LOCK TABLE with no mode is ACCESS EXCLUSIVE.
_WRITER_FRIENDLY_LOCK = re.compile(
    r"\bIN\s+(ACCESS\s+SHARE|ROW\s+SHARE|ROW\s+EXCLUSIVE|SHARE\s+UPDATE\s+EXCLUSIVE)\s+MODE\b", re.IGNORECASE,
)


def shared_database_ddl(source: str) -> list[str]:
    """What schema-changing work ``source`` runs on the shared database; empty when there is none.

    Only a file that uses the shared database counts, and one that takes a private
    database is assumed to run its DDL there.
    """
    if not _USES_SHARED_DATABASE.search(source) or _USES_PRIVATE_DATABASE.search(source):
        return []
    found = [kind for kind, pattern in _DDL.items() if pattern.search(source)]
    if any(not _WRITER_FRIENDLY_LOCK.search(rest) for rest in _LOCK_TABLE.findall(source)):
        found.append("LOCK TABLE in SHARE mode or stronger")
    return found
