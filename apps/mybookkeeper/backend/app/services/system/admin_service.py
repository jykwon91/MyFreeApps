"""MBK-specific admin operations.

Generic admin user-management (list_users, role/active/superuser
toggles, user counts) lives in
``platform_shared.services.admin_user_service``. This module owns only
the MBK-domain operations: clean re-extract, list orgs with member /
transaction counts, and the composite ``get_platform_stats`` that
extends the shared user-stats with MBK's per-domain counts.
"""
from __future__ import annotations

import logging
import uuid

from platform_shared.services.admin_user_service import AdminUserService

from app.db.session import AsyncSessionLocal, unit_of_work
from app.models.user.user import User
from app.repositories import admin_repo, extraction_repo, transaction_repo
from app.repositories.documents import document_re_extract_repo
from app.schemas.system.admin import AdminOrgRead, CleanReExtractResponse, PlatformStats
from app.services.documents.document_read_state import is_being_read
from app.services.transactions.changed_since_booked import changed_since_booked

shared_admin_user_service: AdminUserService[User] = AdminUserService(
    user_model=User,
    unit_of_work=unit_of_work,
    async_session_factory=AsyncSessionLocal,
)

logger = logging.getLogger(__name__)


async def get_platform_stats() -> PlatformStats:
    """User counts (from shared) + MBK-specific org / txn / doc counts."""
    user_stats = await shared_admin_user_service.get_user_stats()
    async with AsyncSessionLocal() as db:
        orgs = await admin_repo.count_organizations(db)
        txns = await admin_repo.count_transactions(db)
        docs = await admin_repo.count_documents(db)
    return PlatformStats(
        total_users=user_stats.total_users,
        active_users=user_stats.active_users,
        inactive_users=user_stats.inactive_users,
        total_organizations=orgs,
        total_transactions=txns,
        total_documents=docs,
    )


async def clean_re_extract(
    organization_id: uuid.UUID,
    document_type: str,
    tax_year: int | None,
    admin: User,
) -> CleanReExtractResponse:
    """Delete what documents of a type booked, and have them read again from scratch.

    ``tax_year`` picks the documents that booked something in that year. Each is
    read whole again, so everything it booked goes, whatever the year. A document
    is left alone when that would lose something reading it again can't bring
    back: a transaction changed since, or a document with no file to read.
    """
    async with unit_of_work() as db:
        docs = await document_re_extract_repo.list_by_document_type(
            db, organization_id, document_type, tax_year=tax_year,
        )
        document_of = await extraction_repo.get_document_ids_by_extraction(db, [d.id for d in docs])
        booked = await transaction_repo.lock_by_extraction_ids(db, list(document_of), organization_id)

        left_alone = await document_re_extract_repo.list_ids_without_a_file(db, [d.id for d in docs])
        left_alone |= {d.id for d in docs if is_being_read(d)}
        left_alone |= {
            document_of[t.extraction_id] for t in booked
            if t.extraction_id is not None and changed_since_booked(t)
        }
        doc_ids = [d.id for d in docs if d.id not in left_alone]
        extraction_ids = [e for e, document_id in document_of.items() if document_id not in left_alone]

        transactions_deleted = await transaction_repo.delete_by_extraction_ids(
            db, extraction_ids, organization_id,
        )
        extractions_deleted = await extraction_repo.delete_by_document_ids(db, doc_ids)
        documents_reset = await document_re_extract_repo.reset_to_processing(db, doc_ids, organization_id)

    logger.info(
        "ADMIN_ACTION clean_re_extract admin=%s org=%s doc_type=%s tax_year=%s "
        "docs=%d left_alone=%d txns=%d extractions=%d",
        admin.id, organization_id, document_type, tax_year,
        len(docs), len(left_alone), transactions_deleted, extractions_deleted,
    )
    return CleanReExtractResponse(
        documents_found=len(docs),
        transactions_deleted=transactions_deleted,
        extractions_deleted=extractions_deleted,
        documents_reset=documents_reset,
        documents_left_alone=len(left_alone),
    )


async def list_all_orgs() -> list[AdminOrgRead]:
    async with AsyncSessionLocal() as db:
        rows = await admin_repo.list_orgs_with_counts(db)
        return [
            AdminOrgRead(
                id=row["id"],
                name=row["name"],
                created_by=row["created_by"],
                owner_email=row["owner_email"],
                created_at=row["created_at"],
                member_count=row["member_count"],
                transaction_count=row["transaction_count"],
            )
            for row in rows
        ]
