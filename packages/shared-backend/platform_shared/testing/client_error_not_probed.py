"""``POST /errors`` for the probe's ``not_probed``: every app that mounts the shared client-errors router lists it."""
from __future__ import annotations

CLIENT_ERRORS_NOT_PROBED = {
    "POST /errors": (
        "the endpoint counts the hourly caps in the report table before it charges the sender, so it answers 500 "
        "where the app has no migrated tables (MyBookkeeper's tests run on in-memory SQLite); the shared package's "
        "tests/test_client_errors_router.py drives its sender limits to 429 against a table"
    ),
}
