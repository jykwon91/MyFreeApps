"""A unique text a test can send in an error report and look the stored report up by."""
from __future__ import annotations

import uuid


def scrub_proof_marker(prefix: str) -> str:
    """``prefix`` plus 32 random hex digits, which ``scrub_client_error_text`` leaves exactly as it is.

    A report's text is scrubbed before it is stored, so a test that finds its report by that text
    needs a marker the scrubber doesn't rewrite. A hyphenated ``uuid4`` is not one: about one in 470
    has a run such as ``ae32-2060678d2f12``, whose ``32-2060678`` has the shape of an employer
    identification number, so the stored text read ``ae[redacted]d2f12`` and the lookup found nothing.
    Hex digits with no hyphens form no SSN or EIN, and with no capitals they never read as a random key.
    """
    return f"{prefix}-{uuid.uuid4().hex}"
