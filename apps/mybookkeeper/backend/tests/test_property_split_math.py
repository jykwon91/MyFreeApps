"""Dividing an amount into per-property shares, to the cent."""
import re
import uuid
from decimal import Decimal

import pytest

from app.core.property_split_constants import (
    SPLIT_AMOUNTS_DONT_ADD_UP,
    SPLIT_NEEDS_TWO_PROPERTIES,
    SPLIT_PROPERTY_REPEATED,
    SPLIT_SHARE_NOT_CENTS,
    SPLIT_SHARE_NOT_POSITIVE,
    SPLIT_TOO_SMALL,
)
from app.services.transactions.property_split_error import PropertySplitError
from app.services.transactions.property_split_math import even_shares, rescaled_shares, validate_shares

A, B, C = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()


class TestEvenShares:
    def test_divides_exactly(self) -> None:
        assert even_shares(Decimal("90.00"), 3) == [Decimal("30.00")] * 3

    def test_odd_cent_goes_to_the_first_share(self) -> None:
        assert even_shares(Decimal("100.00"), 3) == [Decimal("33.34"), Decimal("33.33"), Decimal("33.33")]

    def test_two_odd_cents_go_to_the_first_two(self) -> None:
        assert even_shares(Decimal("100.01"), 3) == [Decimal("33.34"), Decimal("33.34"), Decimal("33.33")]

    def test_shares_always_add_up(self) -> None:
        for total in ("0.07", "1.00", "123.45", "9999.99"):
            for count in (2, 3, 4, 7):
                if Decimal(total) * 100 < count:
                    continue
                assert sum(even_shares(Decimal(total), count)) == Decimal(total)

    def test_one_property_is_not_a_split(self) -> None:
        with pytest.raises(PropertySplitError, match=re.escape(SPLIT_NEEDS_TWO_PROPERTIES)):
            even_shares(Decimal("10.00"), 1)

    def test_fewer_cents_than_properties(self) -> None:
        with pytest.raises(PropertySplitError, match=re.escape(SPLIT_TOO_SMALL)):
            even_shares(Decimal("0.02"), 3)


class TestRescaledShares:
    def test_keeps_the_proportions(self) -> None:
        assert rescaled_shares([Decimal("60.00"), Decimal("40.00")], Decimal("200.00")) == [
            Decimal("120.00"), Decimal("80.00"),
        ]

    def test_even_split_stays_even_with_the_odd_cent_first(self) -> None:
        shares = even_shares(Decimal("90.00"), 3)
        assert rescaled_shares(shares, Decimal("100.00")) == [
            Decimal("33.34"), Decimal("33.33"), Decimal("33.33"),
        ]

    def test_adds_up_to_the_new_total(self) -> None:
        result = rescaled_shares([Decimal("10.01"), Decimal("20.02"), Decimal("30.03")], Decimal("77.77"))
        assert sum(result) == Decimal("77.77")

    @pytest.mark.parametrize(
        ("old", "new_total", "expected"),
        [
            (["99.99", "0.01"], "50.00", ["49.99", "0.01"]),
            (["999.99", "0.01"], "999.00", ["998.99", "0.01"]),
            (["99.99", "0.01"], "1.00", ["0.99", "0.01"]),
            (["0.02", "0.01"], "0.02", ["0.01", "0.01"]),
        ],
    )
    def test_a_share_that_would_round_to_nothing_keeps_a_cent(
        self, old: list[str], new_total: str, expected: list[str],
    ) -> None:
        result = rescaled_shares([Decimal(s) for s in old], Decimal(new_total))
        assert result == [Decimal(s) for s in expected]
        assert sum(result) == Decimal(new_total)

    def test_a_total_down_to_one_cent_per_share_gives_each_exactly_a_cent(self) -> None:
        assert rescaled_shares(
            [Decimal("50.00"), Decimal("30.00"), Decimal("20.00")], Decimal("0.03"),
        ) == [Decimal("0.01")] * 3

    def test_three_ways_with_an_uneven_remainder_adds_up_and_stays_positive(self) -> None:
        result = rescaled_shares([Decimal("0.01"), Decimal("0.01"), Decimal("99.98")], Decimal("0.10"))
        assert sum(result) == Decimal("0.10")
        assert all(share >= Decimal("0.01") for share in result)
        assert result == [Decimal("0.01"), Decimal("0.01"), Decimal("0.08")]

    def test_rejects_a_total_with_fewer_cents_than_shares(self) -> None:
        with pytest.raises(PropertySplitError, match=re.escape(SPLIT_TOO_SMALL)):
            rescaled_shares([Decimal("0.02"), Decimal("0.01")], Decimal("0.01"))

    def test_proportions_are_untouched_when_every_share_survives(self) -> None:
        assert rescaled_shares([Decimal("1.00"), Decimal("3.00")], Decimal("8.00")) == [
            Decimal("2.00"), Decimal("6.00"),
        ]

    def test_the_odd_cent_goes_to_the_share_that_lost_the_most_to_rounding(self) -> None:
        # A third and two thirds of $1.00: 0.333.. and 0.666.., so the cent left over is the second share's.
        assert rescaled_shares([Decimal("1.00"), Decimal("2.00")], Decimal("1.00")) == [
            Decimal("0.33"), Decimal("0.67"),
        ]

    @pytest.mark.parametrize("new_cents", range(3, 60))
    def test_always_adds_up_and_keeps_every_share_positive(self, new_cents: int) -> None:
        old = [Decimal("0.01"), Decimal("7.33"), Decimal("12.50")]
        new_total = Decimal(new_cents) / 100
        result = rescaled_shares(old, new_total)
        assert sum(result) == new_total
        assert all(share > 0 for share in result)

    def test_cents_round_half_up_like_numeric_12_2(self) -> None:
        assert rescaled_shares([Decimal("0.50"), Decimal("0.50")], Decimal("1.005")) == [
            Decimal("0.51"), Decimal("0.50"),
        ]


class TestValidateShares:
    def test_accepts_shares_that_add_up(self) -> None:
        validate_shares(Decimal("100.00"), [(A, Decimal("50.00")), (B, Decimal("30.00")), (C, Decimal("20.00"))])

    @pytest.mark.parametrize(
        ("shares", "message"),
        [
            ([(A, Decimal("100.00"))], SPLIT_NEEDS_TWO_PROPERTIES),
            ([(A, Decimal("50.00")), (A, Decimal("50.00"))], SPLIT_PROPERTY_REPEATED),
            ([(A, Decimal("100.00")), (B, Decimal("0"))], SPLIT_SHARE_NOT_POSITIVE),
            ([(A, Decimal("50.005")), (B, Decimal("49.995"))], SPLIT_SHARE_NOT_CENTS),
            ([(A, Decimal("50.00")), (B, Decimal("49.99"))], SPLIT_AMOUNTS_DONT_ADD_UP),
            ([(A, Decimal("50.00")), (B, Decimal("50.01"))], SPLIT_AMOUNTS_DONT_ADD_UP),
        ],
    )
    def test_rejects(self, shares: list[tuple[uuid.UUID, Decimal]], message: str) -> None:
        with pytest.raises(PropertySplitError, match=re.escape(message)):
            validate_shares(Decimal("100.00"), shares)
