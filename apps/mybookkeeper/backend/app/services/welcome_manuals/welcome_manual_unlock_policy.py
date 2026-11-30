"""Pure rules behind the guest-PIN limits of ``welcome_manual_share_service``."""
from __future__ import annotations

from datetime import datetime, timedelta

from app.core.datetime_utils import as_utc
from app.core.welcome_manual_constants import (
    SHARE_FORGIVE_BUDGET,
    SHARE_FORGIVE_BUDGET_SHORT_PIN,
    SHARE_FORGIVE_CAP,
    SHARE_FREEZE_AFTER_FAILURES,
    SHARE_FREEZE_AFTER_FAILURES_SHORT_PIN,
    SHARE_PIN_LENGTH,
    SHARE_UNLOCK_LOCKOUT_WINDOW_SECONDS,
)
from app.models.welcome_manuals.welcome_manual_unlock_attempt import (
    WelcomeManualUnlockAttempt,
)


def freeze_after(share_pin: str) -> int:
    """How many wrong PINs, from every network together, freeze a share.

    A PIN set before ``SHARE_PIN_LENGTH`` rose to 6 has 10,000 values, not
    1,000,000, so it gets the smaller budget; both cap a guesser's odds of
    finding it at well under 1%.
    """
    if len(share_pin) < SHARE_PIN_LENGTH:
        return SHARE_FREEZE_AFTER_FAILURES_SHORT_PIN
    return SHARE_FREEZE_AFTER_FAILURES


def is_network_locked(attempt: WelcomeManualUnlockAttempt | None, now: datetime) -> bool:
    return (
        attempt is not None
        and attempt.locked_until is not None
        and as_utc(attempt.locked_until) > now
    )


def failures_in_force(attempt: WelcomeManualUnlockAttempt | None, now: datetime) -> int:
    """The network's wrong PINs still counting toward its lockout: none once its
    last miss is a whole lockout window old, so a typo days ago is forgotten."""
    if attempt is None:
        return 0
    if as_utc(attempt.updated_at) <= now - timedelta(seconds=SHARE_UNLOCK_LOCKOUT_WINDOW_SECONDS):
        return 0
    return attempt.failed_count


def forgive_budget(share_pin: str) -> int:
    """How many misses successes may take back off the manual's count over the
    life of the PIN; with the freeze cap, it bounds the wrong PINs a PIN meets."""
    if len(share_pin) < SHARE_PIN_LENGTH:
        return SHARE_FORGIVE_BUDGET_SHORT_PIN
    return SHARE_FORGIVE_BUDGET


def forgivable_misses(
    attempt: WelcomeManualUnlockAttempt | None,
    *,
    share_pin: str,
    already_forgiven: int,
) -> int:
    """How many of a network's misses its success takes back off the manual's
    count: all since its last success, however old and even if they locked it
    out, up to ``SHARE_FORGIVE_CAP``, and never past what is left of the PIN's
    ``forgive_budget`` (``already_forgiven`` is spent). The cap bounds the
    refund when a real guest shares an address (carrier NAT, hotel) with
    someone guessing; the budget bounds them all, however often guests return."""
    if attempt is None:
        return 0
    left = max(0, forgive_budget(share_pin) - already_forgiven)
    return min(attempt.misses_since_success, SHARE_FORGIVE_CAP, left)
