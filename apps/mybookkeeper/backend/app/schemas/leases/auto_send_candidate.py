"""An open rent receipt that automatic sending may send, with what the send needs.

Returned by ``pending_rent_receipt_auto_send_repo.get_auto_sendable`` and ``list_auto_sendable``.
"""
from __future__ import annotations

import datetime as _dt
import uuid

from pydantic import BaseModel


class AutoSendCandidate(BaseModel):
    transaction_id: uuid.UUID
    organization_id: uuid.UUID
    user_id: uuid.UUID
    applicant_id: uuid.UUID
    period_start_date: _dt.date
    period_end_date: _dt.date
