class ReceiptMissingLeaseError(Exception):
    """Tenant has no lease at the house the payment is filed under (or any lease, when it has no house); checked before emailing."""
