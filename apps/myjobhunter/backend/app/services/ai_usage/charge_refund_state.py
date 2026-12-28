from dataclasses import dataclass


@dataclass
class ChargeRefundState:
    """Whether a charge has been handed back. Set before the release, so a second refund is a no-op."""

    refunded: bool = False
