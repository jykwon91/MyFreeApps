"""Internal helpers shared across the signed-lease service modules.

This module is package-private (``_`` prefix) — callers outside this package
must import from ``signed_lease_service`` or the focused service modules.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from collections.abc import Sequence
from typing import Any

from platform_shared.core.storage import StorageNotConfiguredError  # noqa: F401

from app.core.datetime_utils import as_utc
from app.models.applicants.applicant import Applicant
from app.models.inquiries.inquiry import Inquiry
from app.models.leases.signed_lease import SignedLease
from app.models.leases.signed_lease_attachment import SignedLeaseAttachment
from app.models.properties.property import Property
from app.models.user.user import User
from app.repositories.applicants import applicant_repo
from app.repositories.inquiries.inquiry_repo import get_by_applicant_inquiry_id
from app.repositories.leases import (
    lease_template_repo,
    lease_term_version_repo,
    signed_lease_template_repo,
)
from app.repositories.listings import listing_repo
from app.repositories.properties import property_repo
from app.repositories.user import user_repo

from app.schemas.leases.lease_extension_summary import LeaseExtensionSummary
from app.schemas.leases.signed_lease_attachment_response import (
    SignedLeaseAttachmentResponse,
)
from app.schemas.leases.signed_lease_response import SignedLeaseResponse
from app.schemas.leases.signed_lease_summary import SignedLeaseSummary
from app.schemas.leases.signed_lease_template_link import SignedLeaseTemplateLink
from app.services.leases.lease_date_text import parse_lease_date
from app.services.leases.lease_documents_lock import is_lease_documents_locked, is_record_file_locked
from app.services.leases.attachment_response_builder import (
    attach_presigned_urls_to_attachments,
)


# ---------------------------------------------------------------------------
# Exceptions
# ---------------------------------------------------------------------------

class SignedLeaseNotFoundError(LookupError):
    pass


class AttachmentNotFoundError(LookupError):
    pass


class AttachmentBacksExtensionError(ValueError):
    """The addendum is the record of a live extension; undo that first."""


class MissingRequiredValuesError(ValueError):
    pass


class UnreadableLeaseDateError(ValueError):
    """A move-in or move-out date was entered that names no single day. ``keys`` are the placeholders holding one."""

    def __init__(self, keys: list[str]) -> None:
        super().__init__(f"Couldn't read {', '.join(keys)} as a date. Use a form like 2026-05-01 or May 1, 2026.")
        self.keys = keys


class InvalidStatusTransitionError(ValueError):
    pass


class InvalidLeaseStartError(ValueError):
    """A start date can't be set on this lease."""


class CannotEditValuesError(ValueError):
    """``values`` can only be edited while status=draft."""


class AttachmentTooLargeError(ValueError):
    pass


class AttachmentTypeRejectedError(ValueError):
    pass


class InvalidAttachmentKindError(ValueError):
    pass


class InvalidParentLeaseError(ValueError):
    """``parent_lease_id`` doesn't exist, belongs to another tenant, or is
    in a status that can't have a successor (only signed / active / ended)."""


class SuccessorAlreadyExistsError(ValueError):
    """``parent_lease_id`` already has a live successor — only one allowed."""


class ApplicantNotFoundError(LookupError):
    """``applicant_id`` is not one of the caller's live applicants."""


class ListingNotFoundError(LookupError):
    """``listing_id`` is not one of the organization's live listings."""


# Statuses a parent lease must be in for the host to create a successor.
# ``draft`` / ``generated`` / ``sent`` are still being edited — the host
# should finish the original instead. ``terminated`` is closed-and-final.
PARENT_ALLOWED_STATUSES: frozenset[str] = frozenset(
    {"signed", "active", "ended"},
)


# ---------------------------------------------------------------------------
# Allowlist for signed-lease attachment uploads.
# ---------------------------------------------------------------------------

ALLOWED_ATTACHMENT_MIME_TYPES: frozenset[str] = frozenset({
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "image/jpeg",
    "image/png",
    "image/webp",
})

# How long after an extension was committed the host can still undo it.
# Generous window — tenants sometimes change their mind weeks after
# signing the addendum. Undo is strictly reversible (re-extend if needed).
UNDO_WINDOW_DAYS: int = 30

# Status transitions allowed by the host. Backwards transitions are disallowed
# so an "active" lease can't be flipped back to "draft" without a tech reset.
_ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "draft": {"draft", "generated"},
    "generated": {"generated", "sent", "signed"},
    "sent": {"sent", "signed"},
    "signed": {"signed", "active"},
    "active": {"active", "ended", "terminated"},
    "ended": {"ended"},
    "terminated": {"terminated"},
}


# ---------------------------------------------------------------------------
# Status validation
# ---------------------------------------------------------------------------

def _validate_status_transition(current: str, target: str) -> None:
    from app.core.lease_enums import SIGNED_LEASE_STATUSES
    if target == current:
        return
    if target not in SIGNED_LEASE_STATUSES:
        raise InvalidStatusTransitionError(f"Unknown status: {target}")
    if target not in _ALLOWED_TRANSITIONS.get(current, {current}):
        raise InvalidStatusTransitionError(
            f"Cannot move from '{current}' to '{target}'"
        )


# ---------------------------------------------------------------------------
# Response builders
# ---------------------------------------------------------------------------

def _build_summary(
    lease,
    applicant_names: dict[uuid.UUID, str | None] | None = None,
    template_ids: list[uuid.UUID] | None = None,
) -> SignedLeaseSummary:
    summary = SignedLeaseSummary.model_validate(lease)
    updates: dict[str, Any] = {"template_ids": template_ids or []}
    if applicant_names is not None:
        updates["applicant_legal_name"] = applicant_names.get(lease.applicant_id)
    return summary.model_copy(update=updates)


_ATTACHMENT_RESPONSE_COMPUTED = frozenset({"presigned_url", "is_available", "is_locked"})


def _attachment_response(
    row: SignedLeaseAttachment, lease: SignedLease, attachments: Sequence[SignedLeaseAttachment],
) -> SignedLeaseAttachmentResponse:
    """One file, saying whether it is a record file that can no longer change."""
    stored = {
        name: getattr(row, name)
        for name in SignedLeaseAttachmentResponse.model_fields
        if name not in _ATTACHMENT_RESPONSE_COMPUTED
    }
    return SignedLeaseAttachmentResponse(**stored, is_locked=is_record_file_locked(lease, attachments, row))


async def _attachment_responses(rows: Sequence[SignedLeaseAttachment], lease: SignedLease) -> list[SignedLeaseAttachmentResponse]:
    return await attach_presigned_urls_to_attachments([_attachment_response(r, lease, rows) for r in rows])


async def _to_detail(
    lease,
    attachments,
    template_links: list[SignedLeaseTemplateLink],
    latest_extension: "LeaseExtensionSummary | None" = None,
    successor_lease_id: uuid.UUID | None = None,
    applicant_legal_name: str | None = None,
) -> SignedLeaseResponse:
    return SignedLeaseResponse(
        id=lease.id,
        user_id=lease.user_id,
        organization_id=lease.organization_id,
        templates=template_links,
        applicant_id=lease.applicant_id,
        applicant_legal_name=applicant_legal_name,
        listing_id=lease.listing_id,
        property_id=lease.property_id,
        kind=lease.kind,
        values=dict(lease.values or {}),
        status=lease.status,
        starts_on=lease.starts_on,
        ends_on=lease.ends_on,
        notes=lease.notes,
        generated_at=lease.generated_at,
        sent_at=lease.sent_at,
        signed_at=lease.signed_at,
        ended_at=lease.ended_at,
        auto_email_tenant=lease.auto_email_tenant,
        last_emailed_to_tenant_at=lease.last_emailed_to_tenant_at,
        created_at=lease.created_at,
        updated_at=lease.updated_at,
        attachments=await _attachment_responses(attachments, lease),
        documents_locked=is_lease_documents_locked(lease, attachments),
        latest_extension=latest_extension,
        parent_lease_id=lease.parent_lease_id,
        successor_lease_id=successor_lease_id,
    )


async def _resolve_successor_lease_id(
    db,
    *,
    lease_id: uuid.UUID,
) -> uuid.UUID | None:
    """Return the id of the live successor lease, or None."""
    from app.repositories.leases import signed_lease_repo  # local: dodge cycle

    successor = await signed_lease_repo.find_successor(
        db, parent_lease_id=lease_id,
    )
    return successor.id if successor is not None else None


async def _resolve_latest_extension(
    db,
    *,
    lease_id: uuid.UUID,
) -> "LeaseExtensionSummary | None":
    """Load the newest live extension (seed excluded) for inclusion in detail responses."""
    row = await lease_term_version_repo.get_latest_extension(db, lease_id=lease_id)
    if row is None:
        return None
    previous_ends_on = await _term_end_before(db, lease_id=lease_id, version_id=row.id)
    created_at = as_utc(row.created_at)
    return LeaseExtensionSummary(
        id=row.id,
        created_at=created_at,
        starts_on=row.starts_on,
        ends_on=row.ends_on,
        source_attachment_id=row.source_attachment_id,
        previous_ends_on=previous_ends_on,
        undo_expires_at=created_at + _dt.timedelta(days=UNDO_WINDOW_DAYS),
        can_undo=(
            previous_ends_on is not None
            and _undo_window_is_open(created_at, _dt.datetime.now(_dt.timezone.utc))
        ),
    )


def _undo_window_is_open(created_at: _dt.datetime, now: _dt.datetime) -> bool:
    return (now - as_utc(created_at)).days < UNDO_WINDOW_DAYS


async def _term_end_before(
    db,
    *,
    lease_id: uuid.UUID,
    version_id: uuid.UUID,
) -> _dt.date | None:
    """The end date in force without this version: the next-newest extension, else the seed."""
    others = [
        version
        for version in await lease_term_version_repo.list_by_lease(db, lease_id=lease_id)
        if version.id != version_id
    ]
    extension = next((v for v in others if v.source_attachment_id is not None), None)
    seed = next((v for v in others if v.source_attachment_id is None), None)
    previous = extension or seed
    return previous.ends_on if previous is not None else None


async def _resolve_template_links(
    db,
    *,
    lease_id: uuid.UUID,
) -> list[SignedLeaseTemplateLink]:
    """Resolve the ordered list of template links (id + name + version) for a lease."""
    join_rows = await signed_lease_template_repo.list_for_lease(db, lease_id=lease_id)
    if not join_rows:
        return []
    template_ids = [r.template_id for r in join_rows]
    templates = await lease_template_repo.list_by_ids(
        db, template_ids=template_ids,
    )
    templates_by_id = {t.id: t for t in templates}
    links: list[SignedLeaseTemplateLink] = []
    for r in join_rows:
        template = templates_by_id.get(r.template_id)
        if template is None:
            continue
        links.append(
            SignedLeaseTemplateLink(
                id=template.id,
                name=template.name,
                version=template.version,
                display_order=r.display_order,
                template_name_snapshot=r.template_name_snapshot,
                template_version_snapshot=r.template_version_snapshot,
            )
        )
    return links


_START_DATE_KEYS = ("MOVE-IN DATE", "MOVE_IN_DATE", "MOVE IN DATE")
_END_DATE_KEYS = ("MOVE-OUT DATE", "MOVE_OUT_DATE", "MOVE OUT DATE")


def _denormalise_dates(values: dict[str, Any]) -> tuple[_dt.date | None, _dt.date | None]:
    """Pull ``starts_on`` and ``ends_on`` from a values dict if present."""
    starts = next((parse_lease_date(values[k]) for k in _START_DATE_KEYS if k in values), None)
    ends = next((parse_lease_date(values[k]) for k in _END_DATE_KEYS if k in values), None)
    return starts, ends


def _is_blank(value: Any) -> bool:
    return value is None or (isinstance(value, str) and value.strip() == "")


def _check_dates_readable(values: dict[str, Any]) -> None:
    """Refuse a move-in or move-out date that is filled in but names no single day.

    Leaving it blank is the host's call (a month-to-month lease has no move-out). Filling in
    something unreadable would store the lease with no start, which then ranks oldest and holds every date.
    """
    unreadable = [
        key for key in (*_START_DATE_KEYS, *_END_DATE_KEYS)
        if not _is_blank(values.get(key)) and parse_lease_date(values[key]) is None
    ]
    if unreadable:
        raise UnreadableLeaseDateError(unreadable)


async def _validate_parent_lease(
    db,
    *,
    parent_lease_id: uuid.UUID,
    user_id: uuid.UUID,
    organization_id: uuid.UUID,
) -> None:
    """Confirm the parent exists, is owned by the caller, has a successor-
    eligible status, and does not already have a live successor.

    Raises:
        InvalidParentLeaseError: parent not found in this tenant, or its
            status is outside ``PARENT_ALLOWED_STATUSES``.
        SuccessorAlreadyExistsError: parent already has a live successor.
    """
    from app.repositories.leases import signed_lease_repo  # local: dodge cycle

    parent = await signed_lease_repo.get(
        db,
        lease_id=parent_lease_id,
        user_id=user_id,
        organization_id=organization_id,
    )
    if parent is None:
        raise InvalidParentLeaseError(
            f"Parent lease {parent_lease_id} not found in this tenant.",
        )
    if parent.status not in PARENT_ALLOWED_STATUSES:
        raise InvalidParentLeaseError(
            f"Parent lease is in status '{parent.status}'. Only signed, "
            "active, or ended leases can have a successor.",
        )
    existing = await signed_lease_repo.find_successor(
        db, parent_lease_id=parent_lease_id,
    )
    if existing is not None:
        raise SuccessorAlreadyExistsError(
            f"Parent lease already has a successor ({existing.id}). "
            "Delete or supersede that lease before creating another.",
        )


async def _load_resolution_context(
    db,
    *,
    lease,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
) -> tuple[Applicant | None, Inquiry | None, Property | None, User | None]:
    """Load applicant + inquiry + property + host user for placeholder resolution.

    Used by ``add_templates_and_generate`` and ``prefill_addendum_placeholders``
    to populate ``default_source`` resolution against live ORM rows. All four
    return values may be ``None`` — the resolver is expected to tolerate
    missing context (e.g. an imported lease with no listing has no property).
    """
    applicant = await applicant_repo.get(
        db,
        applicant_id=lease.applicant_id,
        organization_id=organization_id,
        user_id=user_id,
    )
    inquiry = None
    if applicant is not None and applicant.inquiry_id is not None:
        inquiry = await get_by_applicant_inquiry_id(
            db,
            inquiry_id=applicant.inquiry_id,
            organization_id=organization_id,
            user_id=user_id,
        )
    property_id = lease.property_id
    if property_id is None and lease.listing_id is not None:
        listing = await listing_repo.get_by_id(
            db, lease.listing_id, organization_id,
        )
        if listing is not None:
            property_id = listing.property_id
    property_record = None
    if property_id is not None:
        property_record = await property_repo.get_by_id(
            db, property_id, organization_id,
        )
    user_record = await user_repo.get_by_id(db, user_id)
    return applicant, inquiry, property_record, user_record
