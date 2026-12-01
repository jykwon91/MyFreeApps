import uuid

from pydantic import BaseModel, ConfigDict

from app.schemas.transactions.transaction import TransactionScope


class TransactionSelectionRef(BaseModel):
    """What the web table and the phone need to tick a row they haven't loaded: its id, and whether bulk Approve applies to it."""

    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    property_id: uuid.UUID | None
    status: str
    transaction_scope: TransactionScope
    # Split across properties: no property_id of its own, but assigned all the same.
    is_split: bool = False
