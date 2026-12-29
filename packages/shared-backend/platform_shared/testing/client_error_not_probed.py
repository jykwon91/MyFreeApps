"""``POST /errors`` for the probe's ``not_probed``: every app that mounts the shared client-errors router lists it."""
from __future__ import annotations

CLIENT_ERRORS_NOT_PROBED = {
    "POST /errors": (
        "the endpoint counts the hourly caps in the report table before it charges the sender, so it needs the "
        "table; tests/test_client_errors_router.py in the shared package drives its limits against one"
    ),
}
