"""A unique text a test can send in an error report and look the stored report up by."""
from __future__ import annotations

import re
import uuid
from typing import Final

from platform_shared.core.scrub_client_error_text import scrub_client_error_text

# Lowercase words joined by single hyphens. The MyBookkeeper E2E fixture (e2e/fixtures/scrub-proof-marker.ts)
# keeps the same rule, and a conformance test holds the two together.
MARKER_PREFIX: Final = re.compile(r"[a-z]+(?:-[a-z]+)*")


def scrub_proof_marker(prefix: str) -> str:
    """``prefix`` plus 32 random hex digits, which ``scrub_client_error_text`` leaves exactly as it is.

    A report's text is scrubbed before it is stored, so a test that finds its report by that text
    needs a marker the scrubber doesn't rewrite. A hyphenated ``uuid4`` is not one: about one in 470
    has a run such as ``ae32-2060678d2f12``, whose ``32-2060678`` has the shape of an employer
    identification number, so the stored text read ``ae[redacted]d2f12`` and the lookup found nothing.

    The guarantee is in the shape, so it never depends on the random digits. Hex digits with no
    hyphens form no SSN or EIN, and with no capitals they never read as a random key. Which leaves the
    prefix: it must be lowercase words joined by hyphens (digits, capitals or ``=`` in it can read as a
    secret), and the marker is run through the scrubber here, so a prefix that does read as one
    (``sk``, which starts an API key) raises every time instead of failing a test now and then.

    Raises ``ValueError`` for a prefix that is not that shape or that scrubbing rewrites.
    """
    if not MARKER_PREFIX.fullmatch(prefix):
        raise ValueError(
            f"A marker prefix is lowercase words joined by single hyphens (like 'auth-chain'); got {prefix!r}. "
            "Digits, capitals and symbols in it can make the scrubber rewrite the marker."
        )
    marker = f"{prefix}-{uuid.uuid4().hex}"
    if scrub_client_error_text(marker) != marker:
        raise ValueError(
            f"The scrubber rewrites a text that starts with {prefix!r} (it reads as a secret), so a report "
            "sent with this marker would be stored under different text. Pick another prefix."
        )
    return marker
