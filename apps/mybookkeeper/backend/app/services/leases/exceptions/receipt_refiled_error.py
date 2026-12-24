from app.services.leases.exceptions.receipt_send_in_progress_error import ReceiptSendInProgressError


class ReceiptRefiledError(ReceiptSendInProgressError):
    """The payment was filed under another house while this send was being prepared.

    Nothing was claimed or sent; the receipt now names the new house and a fresh send takes it.
    """
