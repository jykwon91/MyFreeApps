"""The phone and the website decide what to say from the server's own wording, so the two must not drift apart."""
from __future__ import annotations

from pathlib import Path

from app.core.linkedin_connection_messages import TOO_LARGE

_CLIENT_MESSAGES = Path(__file__).parents[2] / "api-client" / "src" / "constants" / "linkedInConnectionMessages.ts"


def test_the_clients_too_large_line_is_the_servers_own() -> None:
    # The phone gives "unzip it and choose Connections.csv" only for this 413's detail (connectionsImportFailure.ts).
    assert f'tooLarge: "{TOO_LARGE}",' in _CLIENT_MESSAGES.read_text(encoding="utf-8")
