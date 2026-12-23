"""Choosing which of a lease's files go in the tenant email.

Every chosen id must be an emailable file of THIS lease: another lease's id
(same workspace or not) and a file of a kind that is never emailed are refused
before anything is queued; what is sent is exactly what was chosen.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.leases.signed_lease_attachment import SignedLeaseAttachment

from app.repositories.leases import signed_lease_attachment_repo, signed_lease_repo
from app.services.leases import lease_email_service
from app.services.leases.lease_email_service import InvalidEmailAttachmentError
from tests.lease_email_support import EMAIL, email_patches
from tests.lease_regenerate_support import (
    lease_with_rendered_attachment,
    real_uow,  # noqa: F401 — fixture
    storage_double,
)

T = _dt.datetime(2026, 3, 1, 12, tzinfo=_dt.timezone.utc)


@pytest.fixture(autouse=True)
def _own_transactions(real_uow, monkeypatch: pytest.MonkeyPatch) -> None:  # noqa: F811
    monkeypatch.setattr(f"{EMAIL}.unit_of_work", real_uow)


async def _file(db: AsyncSession, lease_id: uuid.UUID, user_id: uuid.UUID, kind: str) -> uuid.UUID:
    row = await signed_lease_attachment_repo.create(
        db, lease_id=lease_id, storage_key=f"signed-leases/{lease_id}/{uuid.uuid4()}", filename=f"{kind}.pdf",
        content_type="application/pdf", size_bytes=1, kind=kind, uploaded_by_user_id=user_id, uploaded_at=T,
    )
    await db.commit()
    return row.id


async def _lease_with_two_emailable_files_and_an_inspection(db: AsyncSession):
    user_id, org_id, _, lease, original = await lease_with_rendered_attachment(db)
    signed = await _file(db, lease.id, user_id, "signed_lease")
    inspection = await _file(db, lease.id, user_id, "move_in_inspection")
    return user_id, org_id, lease.id, original.id, signed, inspection


async def _check(user_id, org_id, lease_id, ids) -> None:  # type: ignore[no-untyped-def]
    with patch(f"{EMAIL}.demo_repo.is_demo_org", AsyncMock(return_value=False)), patch(
        f"{EMAIL}.applicant_repo.get", AsyncMock(return_value=type("A", (), {"contact_email": "t@example.com"})()),
    ):
        await lease_email_service.assert_can_email_tenant(
            lease_id=lease_id, user_id=user_id, organization_id=org_id, attachment_ids=ids,
        )


@pytest.mark.asyncio
async def test_a_subset_of_emailable_files_is_accepted(db: AsyncSession) -> None:
    user_id, org_id, lease_id, original, signed, _ = await _lease_with_two_emailable_files_and_an_inspection(db)
    await _check(user_id, org_id, lease_id, {original})
    await _check(user_id, org_id, lease_id, {original, signed})
    await _check(user_id, org_id, lease_id, None)


@pytest.mark.asyncio
async def test_another_leases_file_is_refused_even_in_the_same_workspace(db: AsyncSession) -> None:
    user_id, org_id, lease_id, original, _, _ = await _lease_with_two_emailable_files_and_an_inspection(db)
    other = await signed_lease_repo.create(
        db, user_id=user_id, organization_id=org_id, applicant_id=uuid.uuid4(), listing_id=None,
        values={}, starts_on=None, ends_on=None, status="generated", kind="generated",
    )
    foreign = await _file(db, other.id, user_id, "rendered_original")
    await db.commit()
    with pytest.raises(InvalidEmailAttachmentError, match="don't belong to this lease"):
        await _check(user_id, org_id, lease_id, {original, foreign})


@pytest.mark.asyncio
async def test_another_workspaces_file_and_an_unknown_id_are_refused_alike(db: AsyncSession) -> None:
    user_id, org_id, lease_id, _, _, _ = await _lease_with_two_emailable_files_and_an_inspection(db)
    _, _, _, _, theirs = await lease_with_rendered_attachment(db)
    for bad in (theirs.id, uuid.uuid4()):
        with pytest.raises(InvalidEmailAttachmentError) as err:
            await _check(user_id, org_id, lease_id, {bad})
        assert str(err.value) == "One or more selected files don't belong to this lease."


@pytest.mark.asyncio
async def test_a_file_of_a_kind_that_is_never_emailed_is_refused(db: AsyncSession) -> None:
    user_id, org_id, lease_id, original, _, inspection = await _lease_with_two_emailable_files_and_an_inspection(db)
    with pytest.raises(InvalidEmailAttachmentError, match="can't be emailed"):
        await _check(user_id, org_id, lease_id, {original, inspection})


@pytest.mark.asyncio
async def test_only_the_chosen_files_are_sent_and_stamped(db: AsyncSession) -> None:
    user_id, org_id, lease_id, original, signed, _ = await _lease_with_two_emailable_files_and_an_inspection(db)
    send = AsyncMock(return_value=True)
    p = email_patches(storage_double(), send)
    with p[0], p[1], p[2], p[3], p[4], p[5]:
        assert await lease_email_service.send_lease_to_tenant(
            lease_id=lease_id, user_id=user_id, organization_id=org_id, attachment_ids={signed},
        ) is True

    assert len(send.call_args.kwargs["attachments"]) == 1
    db.expire_all()
    stamps = {a.id: a.emailed_to_tenant_at for a in await signed_lease_attachment_repo.list_by_lease(db, lease_id)}
    assert stamps[signed] is not None
    assert stamps[original] is None


@pytest.mark.asyncio
async def test_a_chosen_id_that_is_not_emailable_is_never_sent_even_if_it_reaches_the_send(db: AsyncSession) -> None:
    user_id, org_id, lease_id, _, _, inspection = await _lease_with_two_emailable_files_and_an_inspection(db)
    send = AsyncMock(return_value=True)
    p = email_patches(storage_double(), send)
    with p[0], p[1], p[2], p[3], p[4], p[5]:
        assert await lease_email_service.send_lease_to_tenant(
            lease_id=lease_id, user_id=user_id, organization_id=org_id, attachment_ids={inspection},
        ) is False
    send.assert_not_called()


@pytest.mark.asyncio
async def test_no_selection_sends_every_emailable_file(db: AsyncSession) -> None:
    user_id, org_id, lease_id, *_ = await _lease_with_two_emailable_files_and_an_inspection(db)
    send = AsyncMock(return_value=True)
    p = email_patches(storage_double(), send)
    with p[0], p[1], p[2], p[3], p[4], p[5]:
        await lease_email_service.send_lease_to_tenant(lease_id=lease_id, user_id=user_id, organization_id=org_id)
    assert len(send.call_args.kwargs["attachments"]) == 2


@pytest.mark.asyncio
async def test_a_picked_file_deleted_before_the_send_skips_the_whole_email(db: AsyncSession) -> None:
    user_id, org_id, lease_id, original, signed, _ = await _lease_with_two_emailable_files_and_an_inspection(db)
    await db.execute(delete(SignedLeaseAttachment).where(SignedLeaseAttachment.id == signed))
    await db.commit()
    send = AsyncMock(return_value=True)
    p = email_patches(storage_double(), send)
    with p[0], p[1], p[2], p[3], p[4], p[5] as record:
        assert await lease_email_service.send_lease_to_tenant(
            lease_id=lease_id, user_id=user_id, organization_id=org_id, attachment_ids={original, signed},
        ) is False

    send.assert_not_called()
    assert record.await_args.args[1:3] == ("lease_email_skipped", "warning")
    assert record.await_args.args[4]["reason"] == "selected_attachment_unavailable"
    db.expire_all()
    stamps = {a.id: a.emailed_to_tenant_at for a in await signed_lease_attachment_repo.list_by_lease(db, lease_id)}
    assert stamps[original] is None
