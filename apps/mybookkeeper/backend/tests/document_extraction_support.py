"""Runs ``process_document`` on the test database with the Claude read faked."""
from __future__ import annotations

from unittest.mock import AsyncMock, patch

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.context import RequestContext
from app.models.documents.document import Document
from app.models.organization.organization_member import OrgRole
from app.services.extraction.dedup_service import DedupDecision
from app.services.extraction.document_extraction_service import process_document
from tests.document_support import (
    make_document,
    mock_session_factory,
    setup_org_and_user,
    single_invoice_extraction,
)

MODULE = "app.services.extraction.document_extraction_service"
CREATE = DedupDecision(action="create", reason="new")


async def process_with_reading(db: AsyncSession, doc_id, *, during_read=None, extraction=None, decisions=(CREATE,)):
    """Run process_document, calling ``during_read`` while Claude 'is reading'."""
    fake_session, fake_uow = mock_session_factory(db)

    async def claude(*_args, **_kwargs) -> dict:
        if during_read:
            await during_read()
        return extraction or single_invoice_extraction()

    with (
        patch(f"{MODULE}.AsyncSessionLocal", fake_session),
        patch(f"{MODULE}.unit_of_work", fake_uow),
        patch(f"{MODULE}.extract_text_from_pdf", new_callable=AsyncMock, return_value="x" * 80),
        patch(f"{MODULE}.extract_from_text", side_effect=claude),
        patch(f"{MODULE}.resolve_property_id", new_callable=AsyncMock, return_value=None),
        patch(f"{MODULE}.evaluate_dedup", new_callable=AsyncMock, side_effect=list(decisions)),
    ):
        return await process_document(doc_id)


async def add_document(
    db: AsyncSession, status: str, *, owner: RequestContext | None = None,
) -> tuple[Document, RequestContext]:
    if owner is None:
        user, org_id = await setup_org_and_user(db)
        owner = RequestContext(organization_id=org_id, user_id=user.id, org_role=OrgRole.OWNER)
    doc = make_document(owner.organization_id, owner.user_id, status=status)
    db.add(doc)
    await db.commit()
    return doc, owner
