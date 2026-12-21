"""Whether rent receipts are emailed to tenants automatically: the body and response of ``/rent-receipts/auto-send``."""
from __future__ import annotations

from pydantic import BaseModel


class ReceiptAutoSendSetting(BaseModel):
    enabled: bool
