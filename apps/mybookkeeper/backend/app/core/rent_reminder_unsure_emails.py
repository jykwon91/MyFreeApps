"""Which addresses a failed reminder email may still have reached.

A send's row holds the code of the address its current try goes to, and the
codes of other addresses an earlier try on that row may have reached. Addresses
move between the tenant's two email fields between tries, so this is asked of
the address, never of the field.
"""
from __future__ import annotations

from collections.abc import Sequence

from app.core.rent_reminder_constants import MAY_STILL_ARRIVE_ERRORS


def may_have_reached(
    *,
    status: str,
    error_code: str | None,
    recipient_email_hash: str | None,
    earlier_unsure_email_hashes: Sequence[str] | None,
    email_hash: str,
) -> bool:
    """True when this failed email row may still have reached ``email_hash``.

    An unsure try with no code is from before codes were stored: it may have
    gone to any address, so it counts for every one.
    """
    if status != "failed":
        return False
    if error_code in MAY_STILL_ARRIVE_ERRORS and recipient_email_hash in (None, email_hash):
        return True
    return email_hash in (earlier_unsure_email_hashes or ())


def earlier_unsure_after_retry(
    *,
    error_code: str | None,
    recipient_email_hash: str | None,
    earlier_unsure_email_hashes: Sequence[str] | None,
    new_email_hash: str | None,
) -> list[str] | None:
    """What a row must still remember once it is reused for a try to ``new_email_hash``.

    A retry to the same address was confirmed by the operator, and its outcome
    replaces the old one; every other address that may have been reached is kept.
    """
    kept = set(earlier_unsure_email_hashes or ())
    if error_code in MAY_STILL_ARRIVE_ERRORS and recipient_email_hash is not None:
        kept.add(recipient_email_hash)
    kept.discard(new_email_hash)
    return sorted(kept) or None
