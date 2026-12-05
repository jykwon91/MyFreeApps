"""Writes to an applicant's contact details (email, phone).

Each takes an already-loaded, tenant-scoped Applicant row: the caller found it
through ``applicant_repo.get``, which applies the organization and user scope.
The audit listener records the change when the session flushes.
"""
from __future__ import annotations

import datetime as _dt

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.applicants.applicant import Applicant


async def update_contact_email(
    db: AsyncSession,
    *,
    applicant: Applicant,
    contact_email: str | None,
    now: _dt.datetime,
) -> None:
    """Set ``contact_email`` on an already-loaded, tenant-scoped Applicant row."""
    applicant.contact_email = contact_email
    applicant.updated_at = now


async def update_alternate_contact_email(
    db: AsyncSession,
    *,
    applicant: Applicant,
    alternate_contact_email: str | None,
    now: _dt.datetime,
) -> None:
    """Set ``alternate_contact_email`` on an already-loaded, tenant-scoped Applicant row."""
    applicant.alternate_contact_email = alternate_contact_email
    applicant.updated_at = now


async def update_contact_phone(
    db: AsyncSession,
    *,
    applicant: Applicant,
    contact_phone: str | None,
    now: _dt.datetime,
) -> None:
    """Set ``contact_phone`` on an already-loaded, tenant-scoped Applicant row."""
    applicant.contact_phone = contact_phone
    applicant.updated_at = now
