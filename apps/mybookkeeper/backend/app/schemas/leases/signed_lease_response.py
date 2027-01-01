"""Schema for a signed-lease detail view."""
from __future__ import annotations

import datetime as _dt
import uuid
from typing import Any

from pydantic import BaseModel, ConfigDict

from app.schemas.leases.lease_extension_summary import LeaseExtensionSummary
from app.schemas.leases.signed_lease_attachment_response import (
    SignedLeaseAttachmentResponse,
)
from app.schemas.leases.signed_lease_template_link import SignedLeaseTemplateLink


class SignedLeaseResponse(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    organization_id: uuid.UUID
    # Resolved list of templates contributing to this lease (ordered by
    # the host's pick order via display_order). Empty for imported leases.
    templates: list[SignedLeaseTemplateLink]
    applicant_id: uuid.UUID
    applicant_legal_name: str | None = None
    listing_id: uuid.UUID | None = None
    property_id: uuid.UUID | None = None
    kind: str
    values: dict[str, Any]
    status: str
    starts_on: _dt.date | None = None
    ends_on: _dt.date | None = None
    notes: str | None = None
    generated_at: _dt.datetime | None = None
    sent_at: _dt.datetime | None = None
    signed_at: _dt.datetime | None = None
    ended_at: _dt.datetime | None = None
    auto_email_tenant: bool = True
    last_emailed_to_tenant_at: _dt.datetime | None = None
    # Set only on a generate response: the automatic first-generate email was
    # skipped because the user's lease-email allowance is spent, and this is the
    # seconds until a manual send can go. Null otherwise.
    auto_email_skipped_retry_after_seconds: int | None = None
    created_at: _dt.datetime
    updated_at: _dt.datetime
    attachments: list[SignedLeaseAttachmentResponse]
    # The documents are the record of what the tenant was given, so they are
    # never re-rendered. One server-side rule; the clients only read it.
    documents_locked: bool = False
    # The most-recent live extension (seed excluded), or null when the lease
    # is at its original term. Drives the Undo button on the frontend; the
    # client checks ``created_at`` against the 30-day undo window to decide
    # whether to render the button.
    latest_extension: LeaseExtensionSummary | None = None
    # When this lease IS a successor, ``parent_lease_id`` references the
    # prior lease it supersedes. NULL for original (non-successor) leases.
    # Surfaced so the frontend can render a "← prior lease" breadcrumb.
    parent_lease_id: uuid.UUID | None = None
    # ID of the live successor lease (one whose ``parent_lease_id`` points
    # at this row). NULL when no successor exists. Drives the "New lease"
    # button's enabled state on the frontend — a lease that already has a
    # successor cannot have a second one created.
    successor_lease_id: uuid.UUID | None = None

    model_config = ConfigDict(from_attributes=True)
