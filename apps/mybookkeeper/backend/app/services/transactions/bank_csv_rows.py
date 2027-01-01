"""Reads each bank's CSV layout into plain rows, before anything is classified or stored."""
import csv
import io
from collections.abc import Callable, Iterator, Sequence
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal, InvalidOperation

DATE_FORMATS = ("%m/%d/%Y", "%m/%d/%y", "%Y-%m-%d", "%m-%d-%Y", "%d/%m/%Y")
DATE_HEADERS = ("date", "posting date", "trans date", "transaction date")
DESCRIPTION_HEADERS = ("description", "memo", "narrative", "details")
# transactions.amount is NUMERIC(12, 2).
MAX_AMOUNT = Decimal("10000000000")


@dataclass(frozen=True)
class BankCsvRow:
    """One line of a statement. ``amount`` is signed the way a bank prints it: money in is positive."""

    txn_date: date
    amount: Decimal
    description: str


@dataclass(frozen=True)
class BankCsvRows:
    rows: list[BankCsvRow]
    # Lines that have a date and an amount but couldn't be read.
    unreadable: int


@dataclass(frozen=True)
class _Cells:
    date: str
    description: str
    amount: str = ""
    debit: str = ""
    credit: str = ""


def parse_date_flexible(date_str: str) -> date:
    date_str = date_str.strip()
    for fmt in DATE_FORMATS:
        try:
            return datetime.strptime(date_str, fmt).date()
        except ValueError:
            continue
    raise ValueError(f"Unable to parse date: {date_str}")


def parse_amount(text: str) -> Decimal:
    """``1,500.00``, ``-$1,500.00``, ``$-20`` and the accountant's ``(1,500.00)``, which is negative."""
    cleaned = text.strip().replace(",", "").replace("$", "").replace(" ", "")
    in_brackets = cleaned.startswith("(") and cleaned.endswith(")")
    try:
        amount = Decimal(cleaned.strip("()") if in_brackets else cleaned)
    except InvalidOperation as exc:
        raise ValueError(f"Unable to parse amount: {text}") from exc
    if not amount.is_finite() or abs(amount) >= MAX_AMOUNT:
        raise ValueError(f"Amount out of range: {text}")
    return -amount if in_brackets else amount


def read_rows(fmt: str, content: str) -> BankCsvRows:
    """Every line with a date and an amount is either read or counted as unreadable.

    A line with neither (a blank one, or an opening balance) isn't a transaction.
    """
    rows: list[BankCsvRow] = []
    unreadable = 0
    for cells in _READERS[fmt](content):
        if not cells.date or not (cells.amount or cells.debit or cells.credit):
            continue
        try:
            rows.append(BankCsvRow(parse_date_flexible(cells.date), _signed_amount(cells), cells.description))
        except ValueError:
            unreadable += 1
    return BankCsvRows(rows, unreadable)


def _signed_amount(cells: _Cells) -> Decimal:
    if cells.amount:
        return parse_amount(cells.amount)
    # The column says which way the money went. Some banks also put a minus in front of it.
    credit = abs(parse_amount(cells.credit)) if cells.credit else Decimal("0")
    debit = abs(parse_amount(cells.debit)) if cells.debit else Decimal("0")
    return credit - debit


def _cell(row: Sequence[str], index: int | None) -> str:
    return row[index].strip() if index is not None and index < len(row) else ""


def _named_columns(date_column: str) -> Callable[[str], Iterator[_Cells]]:
    def read(content: str) -> Iterator[_Cells]:
        for row in csv.DictReader(io.StringIO(content)):
            yield _Cells(
                date=(row.get(date_column) or "").strip(),
                amount=(row.get("Amount") or "").strip(),
                description=(row.get("Description") or "").strip(),
            )

    return read


def _wellsfargo(content: str) -> Iterator[_Cells]:
    for row in csv.reader(io.StringIO(content)):
        yield _Cells(date=_cell(row, 0), amount=_cell(row, 1), description=_cell(row, 4))


def _generic(content: str) -> Iterator[_Cells]:
    reader = csv.reader(io.StringIO(content))
    headers = [h.lower().strip() for h in next(reader, [])]

    def column(*names: str) -> int | None:
        return next((i for i, h in enumerate(headers) if h in names), None)

    date_col, description_col = column(*DATE_HEADERS), column(*DESCRIPTION_HEADERS)
    amount_col, debit_col, credit_col = column("amount"), column("debit"), column("credit")
    for row in reader:
        yield _Cells(
            date=_cell(row, date_col), description=_cell(row, description_col),
            amount=_cell(row, amount_col), debit=_cell(row, debit_col), credit=_cell(row, credit_col),
        )


_READERS: dict[str, Callable[[str], Iterator[_Cells]]] = {
    "chase": _named_columns("Posting Date"),
    "bofa": _named_columns("Date"),
    "wellsfargo": _wellsfargo,
    "generic": _generic,
}
