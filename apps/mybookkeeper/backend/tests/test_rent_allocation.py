"""Unit tests for FIFO payment allocation.

The scenario that drove this feature is ``test_weekly_payments_fill_a_monthly_charge``:
a tenant charged $1,500 monthly who pays $375 a week. Everything else here
guards the edges around it — partial coverage, spill into the next period,
credit, waivers, and the overdue rule.
"""
from __future__ import annotations

import datetime as _dt
from decimal import Decimal

from app.services.rent.rent_allocation import (
    ChargeInput,
    PaymentInput,
    allocate,
)

AUG = ChargeInput(
    id="aug",
    due_date=_dt.date(2026, 8, 1),
    period_end=_dt.date(2026, 8, 31),
    amount=Decimal("1500.00"),
)
SEP = ChargeInput(
    id="sep",
    due_date=_dt.date(2026, 9, 1),
    period_end=_dt.date(2026, 9, 30),
    amount=Decimal("1500.00"),
)


def _weekly(count: int, amount: str = "375.00") -> list[PaymentInput]:
    return [
        PaymentInput(
            id=f"p{i}",
            paid_on=_dt.date(2026, 8, 3) + _dt.timedelta(days=7 * i),
            amount=Decimal(amount),
        )
        for i in range(count)
    ]


class TestWeeklyPayerOnMonthlyCharge:
    def test_weekly_payments_fill_a_monthly_charge(self) -> None:
        result = allocate([AUG, SEP], _weekly(5))
        aug, sep = result.settlements

        assert aug.allocated == Decimal("1500.00")
        assert aug.remaining == Decimal("0.00")
        assert len(aug.applications) == 4
        # The fifth payment spills into September.
        assert sep.allocated == Decimal("375.00")
        assert sep.remaining == Decimal("1125.00")

    def test_partial_month_reports_progress_not_delinquency(self) -> None:
        """Three of four weekly payments in: on track, not overdue."""
        result = allocate([AUG], _weekly(3))
        aug = result.settlements[0]

        assert aug.allocated == Decimal("1125.00")
        assert aug.remaining == Decimal("375.00")
        assert aug.status(_dt.date(2026, 8, 20)) == "partial"

    def test_short_at_period_end_is_overdue(self) -> None:
        result = allocate([AUG], _weekly(3))
        assert result.settlements[0].status(_dt.date(2026, 9, 2)) == "overdue"

    def test_balance_is_charged_minus_paid(self) -> None:
        result = allocate([AUG, SEP], _weekly(5))
        assert result.total_charged == Decimal("3000.00")
        assert result.total_allocated == Decimal("1875.00")
        assert result.balance == Decimal("1125.00")


class TestSpillAndCredit:
    def test_one_payment_can_span_two_charges(self) -> None:
        big = [PaymentInput(id="big", paid_on=_dt.date(2026, 8, 5), amount=Decimal("2000.00"))]
        result = allocate([AUG, SEP], big)

        assert result.settlements[0].allocated == Decimal("1500.00")
        assert result.settlements[1].allocated == Decimal("500.00")
        # The same payment appears against both charges.
        assert result.settlements[0].applications[0].payment_id == "big"
        assert result.settlements[1].applications[0].payment_id == "big"

    def test_overpayment_becomes_unapplied_credit(self) -> None:
        result = allocate([AUG], _weekly(5))
        assert result.settlements[0].allocated == Decimal("1500.00")
        assert result.total_unapplied == Decimal("375.00")
        # A credit shows as a negative balance, not an error.
        assert result.balance == Decimal("-375.00")

    def test_no_charges_leaves_every_payment_unapplied(self) -> None:
        result = allocate([], _weekly(2))
        assert result.total_unapplied == Decimal("750.00")
        assert result.balance == Decimal("-750.00")

    def test_no_payments_leaves_charge_open(self) -> None:
        result = allocate([AUG], [])
        assert result.settlements[0].allocated == Decimal("0.00")
        assert result.settlements[0].status(_dt.date(2026, 8, 10)) == "open"


class TestOrdering:
    def test_oldest_charge_is_filled_first_regardless_of_input_order(self) -> None:
        result = allocate([SEP, AUG], _weekly(4))
        by_id = {s.charge_id: s for s in result.settlements}
        assert by_id["aug"].allocated == Decimal("1500.00")
        assert by_id["sep"].allocated == Decimal("0.00")

    def test_charges_sharing_a_due_date_use_the_tiebreak(self) -> None:
        a = ChargeInput(
            id="a", due_date=_dt.date(2026, 8, 1), period_end=_dt.date(2026, 8, 31),
            amount=Decimal("100.00"), sort_key=(1,),
        )
        b = ChargeInput(
            id="b", due_date=_dt.date(2026, 8, 1), period_end=_dt.date(2026, 8, 31),
            amount=Decimal("100.00"), sort_key=(0,),
        )
        pay = [PaymentInput(id="p", paid_on=_dt.date(2026, 8, 2), amount=Decimal("100.00"))]
        result = allocate([a, b], pay)
        by_id = {s.charge_id: s for s in result.settlements}
        # Lower sort_key wins, deterministically.
        assert by_id["b"].allocated == Decimal("100.00")
        assert by_id["a"].allocated == Decimal("0.00")


class TestWaivers:
    def test_waived_charge_absorbs_nothing_and_leaves_balance_clear(self) -> None:
        waived = ChargeInput(
            id="aug", due_date=_dt.date(2026, 8, 1),
            period_end=_dt.date(2026, 8, 31), amount=Decimal("1500.00"),
            is_waived=True,
        )
        result = allocate([waived, SEP], _weekly(4))
        by_id = {s.charge_id: s for s in result.settlements}

        assert by_id["aug"].allocated == Decimal("0.00")
        assert by_id["aug"].status(_dt.date(2026, 9, 15)) == "waived"
        # Payments flow past the waived charge into September.
        assert by_id["sep"].allocated == Decimal("1500.00")
        # A waived charge is not owed.
        assert result.total_charged == Decimal("1500.00")
        assert result.balance == Decimal("0.00")


class TestOverdueRule:
    def test_grace_period_makes_overdue_fire_early(self) -> None:
        strict = ChargeInput(
            id="aug", due_date=_dt.date(2026, 8, 1),
            period_end=_dt.date(2026, 8, 31), amount=Decimal("1500.00"),
            overdue_after=_dt.date(2026, 8, 5),
        )
        result = allocate([strict], _weekly(1))
        assert result.settlements[0].status(_dt.date(2026, 8, 4)) == "partial"
        assert result.settlements[0].status(_dt.date(2026, 8, 6)) == "overdue"

    def test_fully_paid_is_never_overdue(self) -> None:
        result = allocate([AUG], _weekly(4))
        assert result.settlements[0].status(_dt.date(2027, 1, 1)) == "paid"


# The case that drove keeping an overpayment: a prorated first month paid with a
# round number. Charges Oct 15-31 (prorated), November, December; payments
# $680, $600, $600.
OCT_PART = ChargeInput(
    id="oct",
    due_date=_dt.date(2026, 10, 15),
    period_end=_dt.date(2026, 10, 31),
    amount=Decimal("658.06"),
)
NOV = ChargeInput(
    id="nov",
    due_date=_dt.date(2026, 11, 1),
    period_end=_dt.date(2026, 11, 30),
    amount=Decimal("1200.00"),
)
DEC = ChargeInput(
    id="dec",
    due_date=_dt.date(2026, 12, 1),
    period_end=_dt.date(2026, 12, 31),
    amount=Decimal("1200.00"),
)


def _prorated_month_payments(*, keep_first: bool) -> list[PaymentInput]:
    """The $680 kept with the $21.94 the host was shown, on October."""
    kept = Decimal("21.94") if keep_first else Decimal("0.00")
    return [
        PaymentInput(
            id="p680", paid_on=_dt.date(2026, 10, 15), amount=Decimal("680.00"),
            kept=kept, kept_charge_id="oct" if keep_first else None,
        ),
        PaymentInput(id="p600a", paid_on=_dt.date(2026, 11, 6), amount=Decimal("600.00")),
        PaymentInput(id="p600b", paid_on=_dt.date(2026, 11, 25), amount=Decimal("600.00")),
    ]


JAN = ChargeInput(
    id="jan", due_date=_dt.date(2027, 1, 1), period_end=_dt.date(2027, 1, 31),
    amount=Decimal("1500.00"),
)
FEB = ChargeInput(
    id="feb", due_date=_dt.date(2027, 2, 1), period_end=_dt.date(2027, 2, 28),
    amount=Decimal("1500.00"),
)
JAN_FEE = ChargeInput(
    id="fee", due_date=_dt.date(2027, 1, 10), period_end=_dt.date(2027, 1, 10),
    amount=Decimal("50.00"),
)


def _jan_feb_payments(*, a: str = "1500.00") -> list[PaymentInput]:
    """A pays January; B pays February and the host kept the $1,500 extra."""
    return [
        PaymentInput(id="a", paid_on=_dt.date(2027, 1, 1), amount=Decimal(a)),
        PaymentInput(
            id="b", paid_on=_dt.date(2027, 1, 20), amount=Decimal("3000.00"),
            kept=Decimal("1500.00"), kept_charge_id="feb",
        ),
    ]


class TestKeptOverpayment:
    def test_by_default_the_extra_spills_into_later_periods(self) -> None:
        result = allocate([OCT_PART, NOV, DEC], _prorated_month_payments(keep_first=False))
        oct_, nov, dec = result.settlements

        assert oct_.allocated == Decimal("658.06")
        assert nov.allocated == Decimal("1200.00")
        assert dec.allocated == Decimal("21.94")
        assert result.balance == Decimal("1178.06")
        assert result.overpayments == {}

    def test_the_extra_offered_is_what_the_payment_carries_past_its_first_charge(self) -> None:
        result = allocate([OCT_PART, NOV, DEC], _prorated_month_payments(keep_first=False))

        offer = result.keepable_extra("p680")
        assert offer is not None
        assert offer.charge_id == "oct"
        assert offer.amount == Decimal("21.94")
        assert result.keepable_extra("p600a") is None

    def test_a_payment_that_overflows_only_because_of_an_earlier_spill_is_not_offered(self) -> None:
        # The second $600 reaches December only because the $680 already put
        # $21.94 into November. Keeping it too would leave November short.
        result = allocate([OCT_PART, NOV, DEC], _prorated_month_payments(keep_first=False))

        assert result.settlements[2].applications[0].payment_id == "p600b"
        assert result.keepable_extra("p600b") is None

    def test_once_the_first_is_kept_the_later_payment_fits_and_nothing_else_is_offered(self) -> None:
        result = allocate([OCT_PART, NOV, DEC], _prorated_month_payments(keep_first=True))

        assert result.keepable_extra("p600a") is None
        assert result.keepable_extra("p600b") is None

    def test_kept_extra_is_shown_on_its_charge_and_counts_toward_nothing(self) -> None:
        result = allocate([OCT_PART, NOV, DEC], _prorated_month_payments(keep_first=True))
        oct_, nov, dec = result.settlements

        assert oct_.allocated == Decimal("658.06")
        assert oct_.overpaid == Decimal("21.94")
        assert oct_.status(_dt.date(2026, 12, 4)) == "paid"
        assert [a.payment_id for a in oct_.applications] == ["p680"]
        assert oct_.applications[0].amount == Decimal("658.06")
        assert nov.allocated == Decimal("1200.00")
        assert [a.payment_id for a in nov.applications] == ["p600a", "p600b"]
        assert dec.allocated == Decimal("0.00")
        assert dec.overpaid == Decimal("0.00")

        assert result.overpayments["p680"].charge_id == "oct"
        assert result.overpayments["p680"].amount == Decimal("21.94")
        assert result.total_overpaid == Decimal("21.94")
        assert result.unapplied == {}
        assert result.balance == Decimal("1200.00")

    def test_kept_amount_is_fixed_when_an_earlier_fee_is_added(self) -> None:
        # Kept "whatever is left over" would grow to $2,950 here and leave
        # February unpaid. The amount the host chose stays $1,500.
        result = allocate([JAN, JAN_FEE, FEB], _jan_feb_payments())
        jan, fee, feb = result.settlements

        assert result.overpayments["b"].amount == Decimal("1500.00")
        assert feb.overpaid == Decimal("1500.00")
        assert jan.allocated == Decimal("1500.00")
        assert fee.allocated == Decimal("50.00")
        assert feb.allocated == Decimal("1450.00")
        assert result.balance == Decimal("50.00")

    def test_kept_amount_is_fixed_when_an_earlier_payment_is_edited_down(self) -> None:
        result = allocate([JAN, FEB], _jan_feb_payments(a="1490.00"))
        jan, feb = result.settlements

        assert result.overpayments["b"].amount == Decimal("1500.00")
        assert jan.allocated == Decimal("1500.00")
        assert feb.allocated == Decimal("1490.00")
        assert result.balance == Decimal("10.00")

    def test_kept_amount_is_fixed_when_an_earlier_charge_comes_back_from_waived(self) -> None:
        # Kept with January waived: B landed on February with $1,500 over. With
        # January charged again, B's remaining $1,500 still pays what it can.
        payments = [
            PaymentInput(
                id="b", paid_on=_dt.date(2027, 1, 20), amount=Decimal("3000.00"),
                kept=Decimal("1500.00"), kept_charge_id="feb",
            ),
        ]
        result = allocate([JAN, FEB], payments)
        jan, feb = result.settlements

        assert jan.allocated == Decimal("1500.00")
        assert feb.allocated == Decimal("0.00")
        assert feb.overpaid == Decimal("1500.00")
        assert result.balance == Decimal("1500.00")

    def test_kept_money_is_never_credit_even_with_no_charge_to_show_it_on(self) -> None:
        # A past-date view leaves the charge it was kept on out of the ledger.
        result_without_dec = allocate([], _prorated_month_payments(keep_first=True))
        assert result_without_dec.overpayments["p680"].charge_id is None
        assert result_without_dec.overpayments["p680"].amount == Decimal("21.94")
        assert result_without_dec.unapplied["p680"] == Decimal("658.06")
        assert result_without_dec.total_overpaid == Decimal("21.94")
        assert result_without_dec.balance == Decimal("-1858.06")

    def test_kept_amount_stays_set_aside_when_its_charge_is_waived(self) -> None:
        waived_oct = ChargeInput(
            id="oct", due_date=OCT_PART.due_date, period_end=OCT_PART.period_end,
            amount=OCT_PART.amount, is_waived=True,
        )
        result = allocate([waived_oct, NOV, DEC], _prorated_month_payments(keep_first=True))
        oct_, nov, dec = result.settlements

        assert oct_.allocated == Decimal("0.00")
        assert oct_.overpaid == Decimal("21.94")
        # The rest of the $680 (658.06) and both 600s fill November and start December.
        assert nov.allocated == Decimal("1200.00")
        assert dec.allocated == Decimal("658.06")
        assert result.balance == Decimal("541.94")

    def test_a_payment_with_no_charge_to_land_on_has_nothing_to_keep(self) -> None:
        early = PaymentInput(id="early", paid_on=_dt.date(2026, 9, 1), amount=Decimal("500.00"))
        result = allocate([], [early])

        assert result.keepable_extra("early") is None
        assert result.unapplied == {"early": Decimal("500.00")}

    def test_credit_past_the_last_charge_is_part_of_the_extra(self) -> None:
        big = PaymentInput(id="big", paid_on=_dt.date(2026, 11, 1), amount=Decimal("1500.00"))
        result = allocate([NOV], [big])

        offer = result.keepable_extra("big")
        assert offer is not None
        assert offer.amount == Decimal("300.00")

    def test_a_payment_that_only_pays_ahead_keeps_what_is_past_its_own_charge(self) -> None:
        # B pays November early and $1,500 more: the extra is the $1,500, not
        # the November rent it was for.
        payments = [
            PaymentInput(id="a", paid_on=_dt.date(2026, 10, 1), amount=Decimal("1500.00")),
            PaymentInput(id="b", paid_on=_dt.date(2026, 10, 20), amount=Decimal("3000.00")),
        ]
        oct_ = ChargeInput(
            id="oct", due_date=_dt.date(2026, 10, 1), period_end=_dt.date(2026, 10, 31),
            amount=Decimal("1500.00"),
        )
        nov = ChargeInput(
            id="nov", due_date=_dt.date(2026, 11, 1), period_end=_dt.date(2026, 11, 30),
            amount=Decimal("1500.00"),
        )
        offer = allocate([oct_, nov], payments).keepable_extra("b")

        assert offer is not None
        assert (offer.charge_id, offer.amount) == ("nov", Decimal("1500.00"))


class TestCatchUpIsNeverAnOverpayment:
    """Money that lands on a charge already due when paid is rent owed."""

    def test_a_late_payment_catching_up_last_month_is_not_offered(self) -> None:
        # January short by $100; February's $1,600 finishes January and pays
        # February, which was due before it was paid.
        payments = [
            PaymentInput(id="p0", paid_on=_dt.date(2027, 1, 5), amount=Decimal("1400.00")),
            PaymentInput(id="p1", paid_on=_dt.date(2027, 2, 3), amount=Decimal("1600.00")),
        ]
        result = allocate([JAN, FEB], payments)

        assert result.settlements[1].applications[-1].payment_id == "p1"
        assert result.keepable_extra("p1") is None
        assert result.balance == Decimal("0.00")

    def test_a_catch_up_payment_that_also_pays_ahead_offers_only_the_part_ahead(self) -> None:
        mar = ChargeInput(
            id="mar", due_date=_dt.date(2027, 3, 1), period_end=_dt.date(2027, 3, 31),
            amount=Decimal("1500.00"),
        )
        payments = [
            PaymentInput(id="p0", paid_on=_dt.date(2027, 1, 5), amount=Decimal("1400.00")),
            PaymentInput(id="p1", paid_on=_dt.date(2027, 2, 3), amount=Decimal("1700.00")),
        ]
        offer = allocate([JAN, FEB, mar], payments).keepable_extra("p1")

        assert offer is not None
        assert offer.amount == Decimal("100.00")

    def test_a_fee_paid_with_the_rent_is_not_offered(self) -> None:
        oct_rent = ChargeInput(
            id="rent", due_date=_dt.date(2026, 10, 1), period_end=_dt.date(2026, 10, 31),
            amount=Decimal("1500.00"),
        )
        fee = ChargeInput(
            id="fee", due_date=_dt.date(2026, 10, 5), period_end=_dt.date(2026, 10, 5),
            amount=Decimal("50.00"),
        )
        paid = PaymentInput(id="p", paid_on=_dt.date(2026, 10, 10), amount=Decimal("1550.00"))

        assert allocate([oct_rent, fee], [paid]).keepable_extra("p") is None

    def test_a_weekly_payer_finishing_last_month_is_not_offered(self) -> None:
        aug = ChargeInput(
            id="aug", due_date=_dt.date(2026, 8, 1), period_end=_dt.date(2026, 8, 31),
            amount=Decimal("1500.00"),
        )
        sep = ChargeInput(
            id="sep", due_date=_dt.date(2026, 9, 1), period_end=_dt.date(2026, 9, 30),
            amount=Decimal("1500.00"),
        )
        weeks = [_dt.date(2026, 8, d) for d in (3, 10, 17, 24)] + [_dt.date(2026, 9, 7)]
        payments = [
            PaymentInput(id=f"w{i}", paid_on=day, amount=Decimal("370.00"))
            for i, day in enumerate(weeks)
        ]
        result = allocate([aug, sep], payments)

        # The September 7th payment finishes August ($20) and pays $350 of
        # September, which was already due.
        assert [a.payment_id for a in result.settlements[1].applications] == ["w4"]
        assert result.keepable_extra("w4") is None

