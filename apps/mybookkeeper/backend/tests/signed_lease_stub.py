"""A minimal ``SignedLeaseResponse`` for route tests that mock the lease services."""
from __future__ import annotations

import datetime as _dt
import uuid

from app.schemas.leases.signed_lease_response import SignedLeaseResponse


def stub_signed_lease(lease_id: uuid.UUID, ends_on: _dt.date) -> SignedLeaseResponse:
    now = _dt.datetime.now(_dt.timezone.utc)
    return SignedLeaseResponse(
        id=lease_id,
        user_id=uuid.uuid4(),
        organization_id=uuid.uuid4(),
        templates=[],
        applicant_id=uuid.uuid4(),
        kind="generated",
        values={},
        status="active",
        starts_on=_dt.date(2026, 1, 1),
        ends_on=ends_on,
        created_at=now,
        updated_at=now,
        attachments=[],
    )
