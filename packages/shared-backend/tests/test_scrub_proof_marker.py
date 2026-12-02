"""``scrub_proof_marker``: a text to look a stored client error report up by, which scrubbing leaves alone."""
from __future__ import annotations

from platform_shared.core.scrub_client_error_text import REDACTED, scrub_client_error_text
from platform_shared.testing.scrub_proof_marker import scrub_proof_marker

# The marker MyRecipes' CI sent (PR #3025): ``auth-chain-{uuid.uuid4()}``. Its "32-2060678" reads as an EIN.
MARKER_THE_SCRUBBER_REWROTE = "auth-chain-a634dd4f-c01b-4eb4-ae32-2060678d2f12"


def test_a_hyphenated_uuid_can_be_rewritten_by_scrubbing() -> None:
    """The reason the helper exists: without it, a lookup by this text finds no report."""
    scrubbed = scrub_client_error_text(MARKER_THE_SCRUBBER_REWROTE)

    assert scrubbed == "auth-chain-a634dd4f-c01b-4eb4-ae[redacted]d2f12"
    assert REDACTED in scrubbed


def test_every_marker_comes_through_scrubbing_unchanged() -> None:
    markers = [scrub_proof_marker("auth-chain") for _ in range(20_000)]

    assert [m for m in markers if scrub_client_error_text(m) != m] == []


def test_markers_with_digits_only_hex_runs_come_through_unchanged() -> None:
    """The worst shapes for the EIN and SSN patterns, all digits, as a hex run can be."""
    assert scrub_client_error_text("audit-skip-" + "1234567890" * 3 + "12") == "audit-skip-" + "1234567890" * 3 + "12"


def test_markers_keep_their_prefix_and_never_repeat() -> None:
    markers = {scrub_proof_marker("serve-only") for _ in range(1_000)}

    assert len(markers) == 1_000
    assert all(m.startswith("serve-only-") and len(m) == len("serve-only-") + 32 for m in markers)
