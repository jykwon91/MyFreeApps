"""``POST /errors`` for the probe's ``not_probed``: every app that mounts the shared client-errors router lists it."""
from __future__ import annotations

CLIENT_ERRORS_NOT_PROBED = {
    "POST /errors": (
        "the probe has no database of its own: driving this endpoint to its 429 writes a report to the database the "
        "app is configured with (a developer's, run locally), and without migrated tables (MyBookkeeper's tests run "
        "on in-memory SQLite) it answers 500; the shared package's tests/test_client_errors_router.py drives its "
        "sender limits to 429 against a table"
    ),
}
