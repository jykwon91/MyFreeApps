from app.services.leases.exceptions.receipt_send_in_progress_error import ReceiptSendInProgressError


class ReceiptRefiledError(ReceiptSendInProgressError):
    """The payment was moved to another house or tenant while this send was being prepared.

    The claim was rolled back and nothing was sent; the receipt names the new house or tenant
    and a fresh send takes it.
    """
