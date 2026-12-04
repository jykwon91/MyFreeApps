"""Database errors stay value-free whichever class SQLAlchemy raises them as.

SQLAlchemy picks the class from the SQLSTATE (2.0.59 replaced a plain
``DBAPIError`` with ``DataError``, ``OperationalError`` and the rest for asyncpg),
and the summary and the text fallback must hold for every one of them.
"""

from __future__ import annotations

import pytest

from platform_shared.core.database_error_summary import summarize_database_error
from platform_shared.core.database_error_text_fallback import withhold_database_text
from tests.database_error_reporting import assert_probe_value_not_sent, report_every_way
from tests.database_error_samples import (
    CAST_SQL,
    PROBE_FRAGMENTS,
    adapter_server_sqlstates,
    driver_error_of,
    server_error,
)


@pytest.mark.parametrize(
    ("sqlstate", "raised_as", "driver_class"),
    [
        pytest.param("22001", "DataError", "StringDataRightTruncationError", id="data"),
        pytest.param("40P01", "OperationalError", "DeadlockDetectedError", id="deadlock"),
        pytest.param(
            "57014", "OperationalError", "QueryCanceledError", id="statement-timeout"
        ),
        pytest.param("42P01", "ProgrammingError", "UndefinedTableError", id="syntax"),
        # A class the adapter has no translation of its own for.
        pytest.param("72000", "DatabaseError", "SnapshotTooOldError", id="unmapped"),
    ],
)
def test_the_summary_names_the_class_sqlalchemy_raises(
    sqlstate: str, raised_as: str, driver_class: str
) -> None:
    assert summarize_database_error(server_error(sqlstate)) == (
        f"sqlalchemy.exc.{raised_as} [database message withheld] "
        f"cause=asyncpg.exceptions.{driver_class} sqlstate={sqlstate} "
        f"[SQL: {CAST_SQL}]"
    )


@pytest.mark.parametrize(
    "sqlstate", [*adapter_server_sqlstates(), "40P01", "57014", "72000"]
)
def test_no_class_of_database_error_carries_its_values(sqlstate: str) -> None:
    error = server_error(sqlstate)
    assert_probe_value_not_sent(report_every_way(error))
    adapter_error = error.orig
    assert adapter_error is not None
    # The driver's own text alone isn't recognisable (see the fallback's
    # docstring); SQLAlchemy's and the adapter's must be.
    for text in (str(error), repr(error), str(adapter_error), repr([adapter_error])):
        withheld = withhold_database_text(text)
        assert [fragment for fragment in PROBE_FRAGMENTS if fragment in withheld] == []
    assert driver_error_of(error).sqlstate == sqlstate
