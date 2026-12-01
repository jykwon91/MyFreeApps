import pytest

from app.core.us_mobile_number import to_us_mobile_e164


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("(713) 555-0100", "+17135550100"),
        ("713.555.0100", "+17135550100"),
        ("1 713 555 0100", "+17135550100"),
        ("+1 713 555 0100", "+17135550100"),
        ("+44 20 7946 0958", None),
        ("+1 713 555 010", None),
        ("555-0100", None),
        ("", None),
        (None, None),
    ],
)
def test_reads_only_plus_one_numbers(raw: str | None, expected: str | None) -> None:
    assert to_us_mobile_e164(raw) == expected
