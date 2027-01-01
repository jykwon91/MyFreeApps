"""Who a payment proof is from, for telling two readings of one payment apart from two payments."""
from app.core.personal_sender_keys import normalize_sender_name
from app.core.vendors import normalize_vendor


def proof_identity(*, payer_name: str | None, vendor: str | None) -> tuple[str, str] | None:
    """The payer when one is named, otherwise the vendor. None when neither is."""
    payer = normalize_sender_name(payer_name)
    if payer:
        return ("payer", payer)
    name = normalize_vendor(vendor)
    return ("vendor", name) if name else None
