"""Who sent an incoming bank payment, read from its description (pure)."""
from __future__ import annotations

import pytest

from app.services.transactions.bank_payer_name_parser import parse_payer_name


@pytest.mark.parametrize(
    ("description", "expected"),
    [
        # Chase Zelle: shouted name, reference digits last.
        ("Zelle payment from ALEX SAMPLE 10000000001", "Alex Sample"),
        ("Zelle payment from ALEX SAMPLE BAC0aa0a0a0", "Alex Sample"),
        # A reference with no digit, and surnames that only start like one.
        ("Zelle payment from ALEX SAMPLE BACabcdefghi", "Alex Sample"),
        ("Zelle payment from JANE BACCHUSWOOD", "Jane Bacchuswood"),
        ("Zelle from Jane Bacchuswood", "Jane Bacchuswood"),
        ("ZELLE PAYMENT FROM MARY-JANE O'NEIL 12345", "Mary-jane O'neil"),
        ("Zelle Transfer from Alex Sample", "Alex Sample"),
        # Zelle alert shape: memo after a dash, colon or "for".
        ("Zelle from Alex Sample — memo: rent", "Alex Sample"),
        ("Zelle from Alex Sample - rent", "Alex Sample"),
        ("Zelle from Alex Sample for November rent", "Alex Sample"),
        ("Zelle from Alex Sample; Conf# 991", "Alex Sample"),
        # Mixed case is kept as written.
        ("Zelle from Ian McDonald", "Ian McDonald"),
        # Wise: full name then brackets, empty or not.
        ("Jordan Middle Placeholder ()", "Jordan Middle Placeholder"),
        ("Jordan Middle Placeholder (rent nov)", "Jordan Middle Placeholder"),
        ("JORDAN MIDDLE PLACEHOLDER ()", "Jordan Middle Placeholder"),
    ],
)
def test_reads_the_sender(description: str, expected: str) -> None:
    assert parse_payer_name(description) == expected


@pytest.mark.parametrize(
    "description",
    [
        None,
        "",
        "Corner Store",
        "Payroll ACME CORP",
        "Zelle payment from 10000000001",
        "Zelle from",
        # Bracketed bank wording is not a person.
        "Interest Payment (Savings)",
        "Wise Deposit ()",
        "ACH Credit (Online)",
        # One word in brackets is not a full name.
        "Refund ()",
        # Digits in the name part of a bracketed description.
        "Store 123 ()",
        # Too many words to be a name.
        "One Two Three Four Five Six ()",
    ],
)
def test_reads_nothing_from_rows_that_are_not_a_person_paying(description: str | None) -> None:
    assert parse_payer_name(description) is None
