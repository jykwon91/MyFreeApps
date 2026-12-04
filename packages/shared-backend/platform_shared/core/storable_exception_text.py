"""An exception's text, fit to store or to show."""

from __future__ import annotations

from sentry_sdk.utils import safe_str

from platform_shared.core.database_error_context import DatabaseErrorContext


def storable_exception_text(exc: BaseException) -> str:
    """``str(exc)`` with the values a database error carries withheld.

    A database error's message holds row values and bound parameters, and the
    Sentry scrubber never sees what is written to a table, a reply or a console.
    Use this for any exception that may be one:

    - a database error becomes its summary (see ``summarize_database_error``);
    - any other exception keeps its text, less whatever it repeats from a
      database error in its chain, and anything ``withhold_database_text``
      recognises.

    Cut the result to length afterwards, never ``exc``'s text beforehand: a
    cut-off database message is no longer recognised.
    """
    context = DatabaseErrorContext([exc])
    summary = context.replacement_for(exc)
    if summary is not None:
        return summary
    return context.scrub_text(safe_str(exc))


__all__ = ["storable_exception_text"]
