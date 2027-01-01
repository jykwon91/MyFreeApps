"""Parse common bank CSV export formats into transactions."""
import csv
import hashlib
import io
import uuid
from collections import Counter
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from app.core.bank_feed_sources import BANK_CSV_EXTERNAL_SOURCE
from app.core.spending_category_enums import TRANSACTION_SCOPE_PERSONAL
from app.models.transactions.transaction import Transaction
from app.services.transactions.bank_csv_rows import parse_amount, parse_date_flexible, read_rows
from app.services.transactions.bank_row_classifier import classify_bank_row


def detect_bank_format(content: str) -> str:
    lines = content.strip().splitlines()
    if not lines:
        return "unknown"

    first_line = lines[0].strip()

    if first_line.startswith("Details,Posting Date,Description,Amount,Type,Balance"):
        return "chase"

    if first_line.startswith("Date,Description,Amount,Running Bal"):
        return "bofa"

    if not first_line[0].isalpha():
        reader = csv.reader(io.StringIO(content))
        for row in reader:
            if len(row) == 5:
                try:
                    parse_date_flexible(row[0])
                    parse_amount(row[1])
                    return "wellsfargo"
                except ValueError:
                    pass
            break

    reader = csv.reader(io.StringIO(content))
    for row in reader:
        lower_row = [c.lower().strip() for c in row]
        has_date = any(col in ("date", "posting date", "trans date", "transaction date") for col in lower_row)
        has_amount = any(col in ("amount", "debit", "credit") for col in lower_row)
        if has_date and has_amount:
            return "generic"
        break

    return "unknown"


@dataclass(frozen=True)
class ParsedBankCsv:
    transactions: list[Transaction]
    unreadable_rows: int


def parse_bank_csv(
    content: str,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    property_id: uuid.UUID | None = None,
    transaction_scope: str = "rental",
    spending_category_id: uuid.UUID | None = None,
) -> ParsedBankCsv:
    fmt = detect_bank_format(content)
    if fmt == "unknown":
        return ParsedBankCsv([], 0)
    read = read_rows(fmt, content)
    transactions = [
        _build_transaction(
            organization_id, user_id, property_id,
            row.txn_date, row.description, -row.amount,
            payment_method="bank_transfer",
            transaction_scope=transaction_scope,
            spending_category_id=spending_category_id,
        )
        for row in read.rows
    ]
    return ParsedBankCsv(_number_repeated_rows(transactions), read.unreadable)


def _number_repeated_rows(transactions: list[Transaction]) -> list[Transaction]:
    """Two coffees at the same price on one day are two rows with one key, which the
    database refuses. The second and later ones get their count in the key; the first
    keeps the plain key, so rows imported before this still count as imported."""
    seen: Counter[str | None] = Counter()
    for txn in transactions:
        key = txn.external_id
        seen[key] += 1
        if seen[key] > 1:
            txn.external_id = f"{key}#{seen[key]}"
    return transactions


def _make_external_id(txn_date: date, amount: Decimal, description: str) -> str:
    desc_hash = hashlib.sha256(description.encode()).hexdigest()[:8]
    return f"{txn_date}_{amount}_{desc_hash}"


def _build_transaction(
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    property_id: uuid.UUID | None,
    txn_date: date,
    description: str,
    amount: Decimal,
    payment_method: str | None = None,
    transaction_scope: str = "rental",
    spending_category_id: uuid.UUID | None = None,
) -> Transaction:
    classification = classify_bank_row(description, amount, transaction_scope)
    if transaction_scope != TRANSACTION_SCOPE_PERSONAL:
        # A spending category only means something on a personal row.
        spending_category_id = None
    amount = classification.amount
    category = classification.category

    return Transaction(
        id=uuid.uuid4(),
        organization_id=organization_id,
        user_id=user_id,
        property_id=property_id,
        transaction_date=txn_date,
        tax_year=txn_date.year,
        vendor=description.strip()[:255] if description else None,
        description=description.strip() if description else None,
        amount=amount,
        transaction_type=classification.transaction_type,
        category=category,
        tags=[category],
        tax_relevant=classification.tax_relevant,
        schedule_e_line=classification.schedule_e_line,
        payment_method=payment_method,
        status="approved",
        is_manual=False,
        external_source=BANK_CSV_EXTERNAL_SOURCE,
        external_id=_make_external_id(txn_date, amount, description),
        transaction_scope=transaction_scope,
        spending_category_id=spending_category_id,
    )
