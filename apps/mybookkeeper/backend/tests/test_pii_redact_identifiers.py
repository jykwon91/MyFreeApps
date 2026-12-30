"""redact_identifiers: what a third party must never be sent."""
import pytest

from app.core.pii import REDACTED, mask_pii, redact_identifiers


@pytest.mark.parametrize("text", [
    "000-00-1234", "000 00 1234", "000.00.1234",  # SSN / ITIN separators
    "00-0000000",  # EIN
    "000000000",
    "0000000000123456", "0000 0000 0000 0000",  # account / card
    "000000000000000000", "0000000000000000000", "00000000000000000000",  # 18, 19, 20 digits
    "000\u201300\u20131234", "00\u20130000000", "000\u201400\u20141234",  # en and em dashes
    "000 - 00 - 1234", "0000.0000.0000", "000\u221200\u22121234",  # spaced, dotted, minus sign
    "(000)\u2013000\u20130000", "(000) - 000 - 0000",
    "000/00/1234", "0000 - 0000 - 0000 - 0000",
    "test.person@example.com",
    "(000) 000-0000", "000-000-0000", "0000000000",
])
def test_identifier_shapes_are_redacted(text: str) -> None:
    assert redact_identifiers(text) == REDACTED


@pytest.mark.parametrize(("text", "expected"), [
    ("acct_000000000_x", "acct_[redacted]_x"),  # glued to "_" or letters
    ("id000000000", "id[redacted]"),
])
def test_digits_glued_to_letters_are_redacted(text: str, expected: str) -> None:
    assert redact_identifiers(text) == expected


@pytest.mark.parametrize("text", [
    "$12,345.67", "2025-06-15", "12/31/2025", "10 Main St", "box_1 1200.50", "Test Property 1", "box_1 1200.50", "TX 78701", "12 Month Plan",
])
def test_non_identifiers_are_unchanged(text: str) -> None:
    assert redact_identifiers(text) == text


def test_no_last_digits_survive() -> None:
    assert "1234" not in redact_identifiers("SSN 000-00-1234 and 00-0001234")


def test_mask_pii_still_keeps_the_last_four_for_the_owner() -> None:
    assert mask_pii("ssn", "000-00-1234") == "***1234"
