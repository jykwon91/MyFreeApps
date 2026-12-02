"""``scrub_proof_marker``: a text to look a stored client error report up by, which scrubbing leaves alone."""
from __future__ import annotations

import uuid

import pytest

from platform_shared.core.scrub_client_error_text import REDACTED, scrub_client_error_text
from platform_shared.testing.scrub_proof_marker import scrub_proof_marker

# The marker MyRecipes' CI sent (PR #3025): ``auth-chain-{uuid.uuid4()}``. Its "32-2060678" reads as an EIN.
MARKER_THE_SCRUBBER_REWROTE = "auth-chain-a634dd4f-c01b-4eb4-ae32-2060678d2f12"

PREFIXES_IN_USE = ["auth-chain", "serve-only", "audit-skip", "browser-uncaught", "a"]

# The 32 hex digits that are worst for the scrubber's number and key patterns: all digits, all one letter,
# and a run of digits (long enough for an EIN's 7 and an SSN's 9) starting at every position.
WORST_CASE_HEX = [
    "12345678901234567890123456789012",
    "0" * 32,
    "9" * 32,
    "a" * 32,
    "f" * 32,
    "abcdef" * 5 + "ab",
    *("a" * start + "1234567890" + "a" * (22 - start) for start in range(23)),
    *("f" * start + "123456789" + "f" * (23 - start) for start in range(24)),
]


def _marker_made_from(monkeypatch: pytest.MonkeyPatch, hex_digits: str, prefix: str) -> str:
    monkeypatch.setattr(uuid, "uuid4", lambda: uuid.UUID(hex=hex_digits))
    return scrub_proof_marker(prefix)


def test_a_hyphenated_uuid_can_be_rewritten_by_scrubbing() -> None:
    """The reason the helper exists: without it, a lookup by this text finds no report."""
    scrubbed = scrub_client_error_text(MARKER_THE_SCRUBBER_REWROTE)

    assert scrubbed == "auth-chain-a634dd4f-c01b-4eb4-ae[redacted]d2f12"
    assert REDACTED in scrubbed


@pytest.mark.parametrize("prefix", PREFIXES_IN_USE)
@pytest.mark.parametrize("hex_digits", WORST_CASE_HEX)
def test_the_worst_digits_come_through_scrubbing_unchanged(
    monkeypatch: pytest.MonkeyPatch, prefix: str, hex_digits: str,
) -> None:
    assert len(hex_digits) == 32
    marker = _marker_made_from(monkeypatch, hex_digits, prefix)

    assert marker == f"{prefix}-{hex_digits}"
    assert scrub_client_error_text(marker) == marker


def test_random_markers_come_through_scrubbing_unchanged() -> None:
    markers = [scrub_proof_marker("auth-chain") for _ in range(2_000)]

    assert [m for m in markers if scrub_client_error_text(m) != m] == []


def test_markers_keep_their_prefix_and_never_repeat() -> None:
    markers = {scrub_proof_marker("serve-only") for _ in range(1_000)}

    assert len(markers) == 1_000
    assert all(m.startswith("serve-only-") and len(m) == len("serve-only-") + 32 for m in markers)


@pytest.mark.parametrize(
    "prefix",
    ["", "AuthChain", "auth_chain", "auth chain", "token=", "case12", "e2e", "-auth", "auth-", "auth--chain", "auth.chain", "é"],
)
def test_a_prefix_that_is_not_lowercase_words_joined_by_hyphens_is_refused(prefix: str) -> None:
    with pytest.raises(ValueError, match="lowercase words joined by single hyphens"):
        scrub_proof_marker(prefix)


@pytest.mark.parametrize("prefix", ["sk", "xoxb", "xoxp", "access-production", "public-sandbox", "link-development"])
def test_a_prefix_that_reads_as_a_secret_is_refused_every_time(prefix: str) -> None:
    """These are the right shape, but start an API key, so the scrubber would rewrite the marker."""
    for _ in range(20):
        with pytest.raises(ValueError, match="scrubber rewrites"):
            scrub_proof_marker(prefix)
