"""A Sentry transport that keeps every envelope in memory."""
from __future__ import annotations

from sentry_sdk.envelope import Envelope
from sentry_sdk.transport import Transport


class CapturingTransport(Transport):
    """Keeps every envelope the SDK would have sent."""

    def __init__(self, options: dict[str, object] | None = None) -> None:
        super().__init__(options)
        self.envelopes: list[Envelope] = []

    def capture_envelope(self, envelope: Envelope) -> None:
        self.envelopes.append(envelope)

    def sent_bytes(self) -> bytes:
        """Everything sent, as it would have gone over the wire."""
        return b"".join(envelope.serialize() for envelope in self.envelopes)
