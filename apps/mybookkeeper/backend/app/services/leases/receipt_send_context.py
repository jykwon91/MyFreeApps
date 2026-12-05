import uuid
from dataclasses import dataclass

from app.models.integrations.integration import Integration
from app.models.leases.pending_rent_receipt import PendingRentReceipt


@dataclass(frozen=True)
class ReceiptSendContext:
    receipt: PendingRentReceipt
    tenant_name: str | None
    # Every address the receipt goes to, on one email: at least one.
    tenant_emails: tuple[str, ...]
    property_address: str
    lease_id: uuid.UUID
    integration: Integration
    landlord_name: str
