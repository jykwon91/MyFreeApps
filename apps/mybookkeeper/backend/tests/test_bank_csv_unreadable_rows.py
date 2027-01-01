"""A statement row is imported or counted as unreadable. It never just disappears."""
import uuid
from decimal import Decimal

import pytest

from app.services.transactions.bank_csv_parser import ParsedBankCsv, parse_bank_csv

ORG_ID, USER_ID = uuid.uuid4(), uuid.uuid4()
CHASE = "Details,Posting Date,Description,Amount,Type,Balance\n"
BOFA = "Date,Description,Amount,Running Bal.\n"
GENERIC = "Date,Description,Amount\n"
DEBIT_CREDIT = "Date,Description,Debit,Credit\n"


def _parse(content: str) -> ParsedBankCsv:
    return parse_bank_csv(content, ORG_ID, USER_ID)


def _figures(parsed: ParsedBankCsv) -> list[tuple[str, Decimal]]:
    return [(t.transaction_type, t.amount) for t in parsed.transactions]


@pytest.mark.parametrize("amount", ['"-$1,500.00"', '"$-1,500.00"', '"(1,500.00)"', '"($1,500.00)"', '" -1,500.00 "'])
@pytest.mark.parametrize("row", [
    CHASE + "DEBIT,01/05/2026,Plumber,{},X,1\n",
    BOFA + "01/05/2026,Plumber,{},1\n",
    GENERIC + "01/05/2026,Plumber,{}\n",
    '"01/05/2026",{},"*","","Plumber"\n',
])
def test_every_way_of_writing_a_negative_amount_is_an_expense(row: str, amount: str) -> None:
    parsed = _parse(row.format(amount))

    assert _figures(parsed) == [("expense", Decimal("1500.00"))]
    assert parsed.unreadable_rows == 0


@pytest.mark.parametrize("bad_row", [
    "01/06/2026,Shop,twenty\n", "2026.01.06,Shop,-20.00\n", "01/06/2026,Shop,NaN\n",
    "01/06/2026,Shop,Infinity\n", "01/06/2026,Shop,1e30\n",
])
def test_a_row_that_cannot_be_read_is_counted(bad_row: str) -> None:
    parsed = _parse(GENERIC + "01/05/2026,Plumber,-5.00\n" + bad_row)

    assert len(parsed.transactions) == 1
    assert parsed.unreadable_rows == 1


def test_lines_that_are_not_transactions_are_not_counted() -> None:
    parsed = _parse(BOFA + "01/01/2026,Beginning balance,,100.00\n\n01/05/2026,Plumber,-5.00,95.00\n01/06/2026\n")

    assert len(parsed.transactions) == 1
    assert parsed.unreadable_rows == 0


@pytest.mark.parametrize(("cells", "expected"), [
    ("5.00,", ("expense", Decimal("5.00"))),
    ("-5.00,", ("expense", Decimal("5.00"))),
    (",5.00", ("income", Decimal("5.00"))),
    (",-5.00", ("income", Decimal("5.00"))),
])
def test_the_column_decides_the_direction(cells: str, expected: tuple[str, Decimal]) -> None:
    assert _figures(_parse(DEBIT_CREDIT + f"01/05/2026,Shop,{cells}\n")) == [expected]
