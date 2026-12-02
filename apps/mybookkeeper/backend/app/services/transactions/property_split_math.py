"""Dividing a transaction's amount into per-property shares, to the cent.

Pure. Shares are whole cents and always add up to the total exactly. The cents
that don't divide evenly go one each to the first shares, in order: $100.00
three ways is $33.34, $33.33, $33.33. The frontend mirrors ``even_shares`` in
``api-client/src/utils/propertySplit.ts`` so the editor previews what the
server saves.
"""
from collections.abc import Sequence
from decimal import ROUND_FLOOR, ROUND_HALF_UP, Decimal

from app.core.property_split_constants import (
    MIN_SPLIT_SHARES,
    SPLIT_AMOUNTS_DONT_ADD_UP,
    SPLIT_NEEDS_TWO_PROPERTIES,
    SPLIT_PROPERTY_REPEATED,
    SPLIT_SHARE_NOT_POSITIVE,
    SPLIT_SHARE_NOT_CENTS,
    SPLIT_TOO_SMALL,
)
from app.services.transactions.property_split_error import PropertySplitError

CENT = Decimal("0.01")


def _to_cents(amount: Decimal) -> int:
    # Half-up, as Postgres rounds a value into Numeric(12,2).
    return int((amount / CENT).to_integral_value(rounding=ROUND_HALF_UP))


def _from_cents(cents: int) -> Decimal:
    return (Decimal(cents) * CENT).quantize(CENT)


def _spread(total_cents: int, floors: list[int]) -> list[Decimal]:
    """The floors, plus one cent each to the first shares until they reach the total."""
    leftover = total_cents - sum(floors)
    return [_from_cents(cents + (1 if i < leftover else 0)) for i, cents in enumerate(floors)]


def even_shares(total: Decimal, count: int) -> list[Decimal]:
    """``total`` in ``count`` equal shares; the odd cents go to the first ones."""
    if count < MIN_SPLIT_SHARES:
        raise PropertySplitError(SPLIT_NEEDS_TWO_PROPERTIES)
    total_cents = _to_cents(total)
    if total_cents < count:
        raise PropertySplitError(SPLIT_TOO_SMALL)
    return _spread(total_cents, [total_cents // count] * count)


def _floor_cents(ideal: Decimal) -> int:
    return int(ideal.to_integral_value(rounding=ROUND_FLOOR))


def _largest_remainder(ideals: Sequence[Decimal], total_cents: int) -> list[Decimal]:
    """Each ideal rounded down, then the cents still missing to the biggest remainders (the first on a tie)."""
    floors = [_floor_cents(ideal) for ideal in ideals]
    by_remainder = sorted(range(len(ideals)), key=lambda i: (floors[i] - ideals[i], i))
    extra = set(by_remainder[: total_cents - sum(floors)])
    return [_from_cents(floor + (1 if i in extra else 0)) for i, floor in enumerate(floors)]


def rescaled_shares(shares: Sequence[Decimal], new_total: Decimal) -> list[Decimal]:
    """The shares kept in proportion when the transaction's amount changes to ``new_total``.

    Proportional to the cent, the cents that don't divide going to the shares
    that lost the most to rounding down. When a share would still round to
    nothing (a $0.01 share of a much smaller total), every share keeps a cent
    first and only the rest is divided in proportion. Raises only when
    ``new_total`` has fewer cents than there are shares.
    """
    old_cents = [_to_cents(share) for share in shares]
    new_cents = _to_cents(new_total)
    if new_cents < len(old_cents):
        raise PropertySplitError(SPLIT_TOO_SMALL)
    old_total = sum(old_cents)
    result = _largest_remainder([Decimal(cents) * new_cents / old_total for cents in old_cents], new_cents)
    if all(share > 0 for share in result):
        return result
    spare_cents = new_cents - len(old_cents)
    return _largest_remainder([1 + Decimal(cents) * spare_cents / old_total for cents in old_cents], new_cents)


def validate_shares(total: Decimal, shares: Sequence[tuple[object, Decimal]]) -> None:
    """Two or more distinct properties, each a positive whole-cent share, adding up to ``total``."""
    if len(shares) < MIN_SPLIT_SHARES:
        raise PropertySplitError(SPLIT_NEEDS_TWO_PROPERTIES)
    property_ids = [property_id for property_id, _ in shares]
    if len(set(property_ids)) != len(property_ids):
        raise PropertySplitError(SPLIT_PROPERTY_REPEATED)
    for _, amount in shares:
        if amount <= 0:
            raise PropertySplitError(SPLIT_SHARE_NOT_POSITIVE)
        if amount != amount.quantize(CENT):
            raise PropertySplitError(SPLIT_SHARE_NOT_CENTS)
    if sum(amount for _, amount in shares) != total:
        raise PropertySplitError(SPLIT_AMOUNTS_DONT_ADD_UP)
