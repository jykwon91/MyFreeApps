"""Whether a row is tied to a bank feed's record of money that moved.

The bank transaction is the record: no document or duplicate action may delete
such a row or drop its bank identity, and the next sync or CSV import finds it
by that identity (see ``bank_feed_sources``).
"""
from app.core.bank_feed_sources import BANK_FEED_SOURCES


def is_bank_linked(external_source: str | None, external_id: str | None) -> bool:
    return external_id is not None and external_source in BANK_FEED_SOURCES
