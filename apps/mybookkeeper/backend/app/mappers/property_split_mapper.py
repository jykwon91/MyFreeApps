"""Building property share rows."""
from app.models.transactions.transaction import Transaction
from app.models.transactions.transaction_property_split import TransactionPropertySplit


def copied_shares(source: Transaction) -> list[TransactionPropertySplit]:
    """New share rows for a row not yet saved, one per share of ``source``."""
    return [
        TransactionPropertySplit(property_id=share.property_id, amount=share.amount)
        for share in source.property_splits
    ]
