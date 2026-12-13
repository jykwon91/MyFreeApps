"""Tell "Postgres refused this row's values" apart from every other database error."""
from __future__ import annotations

from sqlalchemy.exc import DBAPIError

# SQLSTATE classes: 22 data exception (too long, out of range, bad bytes),
# 23 integrity constraint, 54 program limit (a value too big to index).
_ROW_ERROR_CLASSES = ("22", "23", "54")


def rejected_row_reason(exc: DBAPIError) -> str | None:
    """Postgres's message if ``exc`` is about the row's values, else ``None``.

    The message names the limit, type or constraint, never the row's values
    (those are in the DETAIL line, which is left out). The original asyncpg
    exception is the adapter error's ``__cause__``.
    """
    driver_error = getattr(exc.orig, "__cause__", None) or exc.orig
    sqlstate = getattr(driver_error, "sqlstate", None)
    if not sqlstate or not sqlstate.startswith(_ROW_ERROR_CLASSES):
        return None
    return f"{sqlstate} {getattr(driver_error, 'message', type(driver_error).__name__)}"
