"""Is a synced bank row the same money as a row already on file from an email
or a document? Pure.

The caller has already narrowed candidates to live rows in the same org with
the same amount and direction, on no account or the same account, and not
linked to any source id. What is left to decide here:

* **Person-to-person** (the bank description names a payer, e.g. ``Zelle
  payment from ALEX SAMPLE 100…``): dated within
  ``PLAID_COPY_MATCH_WINDOW_DAYS_P2P`` days and the row on file names the same
  payer. Two different people paying the same amount days apart never match.
* **Anything else**: dated within ``PLAID_COPY_MATCH_WINDOW_DAYS_OTHER`` days
  and the row's vendor and the bank's name contain one another. A vendor that
  is only a payment rail (``Zelle``) says nothing about the payee and never
  matches. The same bill a month later is outside the window.

Only a match that is the one candidate either way is acted on; anything
ambiguous is left for the duplicate review.

**Bills** are matched only by ``bill_payment_pairs``, never by the rules
above: a window of a few days would give a payment to next month's bill when it
posts just before that bill's date. An approved utility bill on file is paid by
autopay up to
``PLAID_BILL_PAYMENT_MAX_DAYS`` after its date, and the same biller often
charges the same amount every month or for several properties, so payments are
paired with bills in date order: each payment takes the oldest unpaid bill in
its window.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from collections import Counter
from collections.abc import Iterable, Sequence

from app.core.plaid_constants import (
    PLAID_BILL_CATEGORIES,
    PLAID_BILL_PAYMENT_MAX_DAYS,
    PLAID_COPY_MATCH_WINDOW_DAYS_OTHER,
    PLAID_COPY_MATCH_WINDOW_DAYS_P2P,
    PLAID_COPY_MIN_VENDOR_LENGTH,
    PLAID_COPY_P2P_RAILS,
)
from app.core.tags import TRANSACTION_TYPE_EXPENSE
from app.core.transaction_statuses import COUNTED_STATUS
from app.models.transactions.transaction import Transaction
from app.services.transactions.bank_payer_name_parser import parse_payer_name


def _compact(value: str | None) -> str:
    return "".join(ch for ch in (value or "").lower() if ch.isalnum())


def _bank_payer(bank_texts: Sequence[str | None]) -> str | None:
    for text in bank_texts:
        payer = parse_payer_name(text)
        if payer:
            return payer
    return None


def _same_payer(bank_payer: str, candidate: Transaction) -> bool:
    on_file = candidate.payer_name or parse_payer_name(candidate.description)
    return on_file is not None and " ".join(on_file.lower().split()) == bank_payer.lower()


def _same_vendor(bank_texts: Sequence[str | None], candidate: Transaction) -> bool:
    vendor = _compact(candidate.vendor)
    if len(vendor) < PLAID_COPY_MIN_VENDOR_LENGTH or vendor in PLAID_COPY_P2P_RAILS:
        return False
    for text in (_compact(t) for t in bank_texts):
        if not text or text in PLAID_COPY_P2P_RAILS:
            continue
        if vendor in text or (len(text) >= PLAID_COPY_MIN_VENDOR_LENGTH and text in vendor):
            return True
    return False


def is_same_money(
    *, bank_date: _dt.date, bank_texts: Sequence[str | None], candidate: Transaction,
) -> bool:
    days_apart = abs((candidate.transaction_date - bank_date).days)
    bank_payer = _bank_payer(bank_texts)
    if bank_payer is not None:
        return days_apart <= PLAID_COPY_MATCH_WINDOW_DAYS_P2P and _same_payer(bank_payer, candidate)
    return days_apart <= PLAID_COPY_MATCH_WINDOW_DAYS_OTHER and _same_vendor(bank_texts, candidate)


def is_bill(row: Transaction) -> bool:
    """An approved bill: a row still waiting for review counts nowhere, so
    folding a payment into it would take the money out of the totals."""
    return (
        row.transaction_type == TRANSACTION_TYPE_EXPENSE
        and row.category in PLAID_BILL_CATEGORIES
        and row.status == COUNTED_STATUS
    )


def is_bill_from_paperwork(row: Transaction) -> bool:
    """A bill a document or a person filed, as opposed to a row the sync made."""
    return is_bill(row) and (row.extraction_id is not None or row.is_manual)


def is_paperwork_a_person_kept(row: Transaction) -> bool:
    """A document's or a typed row that a person kept over the bank's copy of it."""
    return row.duplicate_reviewed_at is not None and (row.extraction_id is not None or row.is_manual)


def _same_biller(bank_texts: Sequence[str | None], candidate: Transaction) -> bool:
    vendor = _compact(candidate.vendor)
    if vendor and vendor not in PLAID_COPY_P2P_RAILS and any(_compact(t) == vendor for t in bank_texts):
        return True
    return _same_vendor(bank_texts, candidate)


def is_bill_payment(
    *, bank_date: _dt.date, bank_texts: Sequence[str | None], candidate: Transaction,
) -> bool:
    if not is_bill(candidate) or _bank_payer(bank_texts) is not None:
        return False
    days_after = (bank_date - candidate.transaction_date).days
    if not -PLAID_COPY_MATCH_WINDOW_DAYS_OTHER <= days_after <= PLAID_BILL_PAYMENT_MAX_DAYS:
        return False
    return _same_biller(bank_texts, candidate)


def only_copy(
    *, bank_date: _dt.date, bank_texts: Sequence[str | None], candidates: Iterable[Transaction],
) -> Transaction | None:
    """The one row on file that is this money, or ``None`` when there is none
    or more than one."""
    matches = [
        c for c in candidates
        if not is_bill(c) and is_same_money(bank_date=bank_date, bank_texts=bank_texts, candidate=c)
    ]
    return matches[0] if len(matches) == 1 else None


def _marked_distinct(synced: Transaction, on_file: Transaction) -> bool:
    return bool(synced.duplicate_reviewed_at and on_file.duplicate_reviewed_at)


def _in_date_order(pair: tuple[Transaction, Transaction]) -> tuple[_dt.date, str, _dt.date, str]:
    synced, on_file = pair
    return synced.transaction_date, str(synced.id), on_file.transaction_date, str(on_file.id)


def bill_payment_pairs(
    pairs: Iterable[tuple[Transaction, Transaction]],
) -> list[tuple[Transaction, Transaction]]:
    """``(payment, bill)`` pairs, each row used once: payments oldest first,
    each taking the oldest bill still unpaid that it can pay."""
    payable = [
        (synced, on_file) for synced, on_file in pairs
        if not _marked_distinct(synced, on_file)
        and is_bill_payment(
            bank_date=synced.transaction_date,
            bank_texts=(synced.vendor, synced.description),
            candidate=on_file,
        )
    ]
    used: set[uuid.UUID] = set()
    chosen: list[tuple[Transaction, Transaction]] = []
    for synced, on_file in sorted(payable, key=_in_date_order):
        if synced.id in used or on_file.id in used:
            continue
        used.update((synced.id, on_file.id))
        chosen.append((synced, on_file))
    return chosen


def copy_pairs(
    pairs: Sequence[tuple[Transaction, Transaction]],
) -> list[tuple[Transaction, Transaction]]:
    """Every stored pair to fold: the unambiguous copies, then bill payments
    among the rows those leave."""
    certain = unambiguous_pairs(pairs)
    taken = {row.id for pair in certain for row in pair}
    rest = [(s, f) for s, f in pairs if s.id not in taken and f.id not in taken]
    return certain + bill_payment_pairs(rest)


def unambiguous_pairs(
    pairs: Iterable[tuple[Transaction, Transaction]],
) -> list[tuple[Transaction, Transaction]]:
    """``(synced row, row on file)`` pairs that are the same money, keeping only
    those where each row matches nothing else. A pair the person already
    marked "not duplicates" (both rows reviewed) is never merged."""
    matched = [
        (synced, on_file) for synced, on_file in pairs
        if not _marked_distinct(synced, on_file)
        and not is_bill(on_file)
        and is_same_money(
            bank_date=synced.transaction_date,
            bank_texts=(synced.vendor, synced.description),
            candidate=on_file,
        )
    ]
    synced_counts: Counter[uuid.UUID] = Counter(s.id for s, _ in matched)
    on_file_counts: Counter[uuid.UUID] = Counter(f.id for _, f in matched)
    return [
        (s, f) for s, f in matched
        if synced_counts[s.id] == 1 and on_file_counts[f.id] == 1
    ]
