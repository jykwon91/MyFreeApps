"""Which addresses a failed reminder email may still have reached.

A send's row holds the code of the address its current try goes to, and the
codes of other addresses an earlier try on that row may have reached. Addresses
move between the tenant's two email fields between tries, so this is asked of
the address, never of the field.
"""
from __future__ import annotations

from collections.abc import Sequence

from app.core.rent_reminder_constants import ANY_EMAIL_ADDRESS_MARKER, MAY_STILL_ARRIVE_ERRORS
from app.core.rent_reminder_enums import RENT_REMINDER_CHANNEL_EMAIL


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
    gone to any address, so it counts for every one, also once its row has been
    reused (``ANY_EMAIL_ADDRESS_MARKER``).
    """
    if status != "failed":
        return False
    if error_code in MAY_STILL_ARRIVE_ERRORS and recipient_email_hash in (None, email_hash):
        return True
    earlier = earlier_unsure_email_hashes or ()
    return email_hash in earlier or ANY_EMAIL_ADDRESS_MARKER in earlier


def earlier_unsure_after_retry(
    *,
    channel: str,
    error_code: str | None,
    recipient_email_hash: str | None,
    earlier_unsure_email_hashes: Sequence[str] | None,
    new_email_hash: str | None,
) -> list[str] | None:
    """What an email row must still remember once reused for a try to ``new_email_hash``.

    A retry to the same address was confirmed by the operator, and its outcome
    replaces the old one; every other address that may have been reached is kept.
    An unsure try with no code can't be told apart from the new one, so it stays
    remembered for every address.
    """
    if channel != RENT_REMINDER_CHANNEL_EMAIL:
        return None
    kept = set(earlier_unsure_email_hashes or ())
    if error_code in MAY_STILL_ARRIVE_ERRORS:
        kept.add(recipient_email_hash or ANY_EMAIL_ADDRESS_MARKER)
    kept.discard(new_email_hash)
    return sorted(kept) or None
