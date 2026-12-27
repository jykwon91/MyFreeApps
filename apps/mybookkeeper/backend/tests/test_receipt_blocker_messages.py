from app.services.leases.exceptions import ReceiptMissingLeaseError
from app.services.leases.receipt_send_readiness import blocker_error


def test_the_no_lease_refusal_does_not_claim_the_payment_has_a_house() -> None:
    error = blocker_error("no_lease")

    assert isinstance(error, ReceiptMissingLeaseError)
    assert str(error) == (
        "This tenant has no lease to file the receipt under. Add their lease (for the house "
        "the payment is filed under, if it has one), or move the payment to the right house, then send."
    )
