"""Find test code that changes the schema of the shared Postgres test database.

Every xdist worker writes the one ``MBK_TEST_POSTGRES_URL`` database at the same
time, so DDL there (or a table lock that blocks writers) deadlocks with them
even when its transaction is rolled back. A file that needs DDL takes a
database of its own from ``private_postgres_database`` and is listed below; this
reports the files that run DDL on the shared one.

A file counts as using the shared database when it names ``MBK_TEST_POSTGRES_URL``,
``POSTGRES_URL`` or ``transaction_postgres_support``. SQL is read from its string
literals (docstrings and comments are prose, so they are skipped; adjacent literals
are joined, as Python joins them), and schema calls from attribute access
(``migration.downgrade``, ``metadata.create_all``).

Blind spots:

- DDL in a helper module that never names the shared database itself, called
  by a test with the shared URL.
- SQL assembled at run time: split across ``+``, ``.format`` or an f-string
  placeholder, or read from a file.
- A migration's ``upgrade``/``downgrade`` imported by name and called bare
  (``upgrade()``) rather than through its module.
"""
import ast
import re

_USES_SHARED_DATABASE = re.compile(r"MBK_TEST_POSTGRES_URL|\bPOSTGRES_URL\b|transaction_postgres_support")

# Test files that run their DDL in a database of their own (``migrated_private_database``).
# Only their LOCK statements are still checked: those may reach the shared database too.
RUNS_DDL_IN_A_PRIVATE_DATABASE = frozenset({
    # The emailproof261230 downgrade test drops the table other workers write.
    "test_email_payment_proofs_postgres.py",
    # The attachtext261230 downgrade tests: the downgrade takes ACCESS EXCLUSIVE on email_queue.
    "test_email_queue_attachment_text_migration_postgres.py",
    # The splitconsist261201 upgrade/downgrade tests. On the shared database they only
    # hold transactions IN ROW EXCLUSIVE MODE, as another worker's writer would.
    "test_split_consistency_migration_postgres.py",
    # The tsnotnull261230 upgrade/downgrade tests: SET NOT NULL takes ACCESS EXCLUSIVE on four tables.
    "test_timestamps_not_null_migration_postgres.py",
})

_SCHEMA_CALLS = {
    "a migration's upgrade or downgrade": frozenset({"upgrade", "downgrade"}),
    "metadata.create_all or drop_all": frozenset({"create_all", "drop_all"}),
}

_STATEMENT_START = r"(?:^|;)\s*"
_DDL_SQL = {
    "CREATE/DROP TRIGGER": re.compile(r"\b(CREATE(\s+OR\s+REPLACE)?|DROP)\s+(CONSTRAINT\s+)?TRIGGER\b", re.I),
    "ALTER TABLE": re.compile(r"\bALTER\s+TABLE\b", re.I),
    # Not CREATE TEMP/TEMPORARY TABLE: a session's own table locks nothing shared.
    "CREATE/DROP TABLE": re.compile(r"\b(CREATE|DROP)\s+TABLE\b", re.I),
    "CREATE/DROP INDEX": re.compile(r"\b(CREATE|DROP)\s+(UNIQUE\s+)?INDEX\b", re.I),
    "TRUNCATE": re.compile(_STATEMENT_START + r"TRUNCATE\b", re.I | re.M),
    "REINDEX": re.compile(_STATEMENT_START + r"REINDEX\b", re.I | re.M),
    "VACUUM FULL": re.compile(_STATEMENT_START + r"VACUUM\b[^;]*?\bFULL\b", re.I | re.M),
    "CLUSTER": re.compile(_STATEMENT_START + r"CLUSTER\b", re.I | re.M),
}

LOCK_FINDING = "LOCK TABLE in SHARE mode or stronger"
# ``LOCK [TABLE] [ONLY] name[, ...] [IN mode MODE] [NOWAIT]``, up to the end of the statement.
_LOCK = re.compile(_STATEMENT_START + r"LOCK\s+(?:TABLE\s+)?(?:ONLY\s+)?[\w\".]+[^;]*", re.I | re.M)
# The modes that let other sessions keep writing. A LOCK with no mode is ACCESS EXCLUSIVE.
_WRITER_FRIENDLY_LOCK = re.compile(
    r"\bIN\s+(ACCESS\s+SHARE|ROW\s+SHARE|ROW\s+EXCLUSIVE|SHARE\s+UPDATE\s+EXCLUSIVE)\s+MODE\b", re.I,
)


def _docstrings(tree: ast.Module) -> set[int]:
    """The ids of the module, class and function docstring nodes."""
    found: set[int] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Module | ast.ClassDef | ast.FunctionDef | ast.AsyncFunctionDef) and node.body:
            first = node.body[0]
            if isinstance(first, ast.Expr) and isinstance(first.value, ast.Constant) and isinstance(first.value.value, str):
                found.add(id(first.value))
    return found


def _string_literals(tree: ast.Module) -> list[str]:
    docstrings = _docstrings(tree)
    return [
        node.value for node in ast.walk(tree)
        if isinstance(node, ast.Constant) and isinstance(node.value, str) and id(node) not in docstrings
    ]


def _attribute_names(tree: ast.Module) -> set[str]:
    return {node.attr for node in ast.walk(tree) if isinstance(node, ast.Attribute)}


def _holds_off_writers(sql: str) -> bool:
    return any(not _WRITER_FRIENDLY_LOCK.search(lock.group()) for lock in _LOCK.finditer(sql))


def shared_database_ddl(filename: str, source: str) -> list[str]:
    """What schema-changing work the test file ``filename`` runs on the shared database; empty when none."""
    if not _USES_SHARED_DATABASE.search(source):
        return []
    tree = ast.parse(source, filename=filename)
    literals = _string_literals(tree)
    found: list[str] = []
    if filename not in RUNS_DDL_IN_A_PRIVATE_DATABASE:
        attributes = _attribute_names(tree)
        found += [kind for kind, names in _SCHEMA_CALLS.items() if attributes & names]
        found += [kind for kind, pattern in _DDL_SQL.items() if any(pattern.search(sql) for sql in literals)]
    if any(_holds_off_writers(sql) for sql in literals):
        found.append(LOCK_FINDING)
    return found
