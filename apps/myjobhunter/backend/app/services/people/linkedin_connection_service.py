"""Importing the LinkedIn connections export and showing who the user knows.

Nothing here requests anything from linkedin.com.
"""
from __future__ import annotations

import asyncio
import logging
import uuid
from datetime import datetime, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from app.core import linkedin_connection_messages as messages
from app.core.company_key import company_key
from app.db.session import unit_of_work
from app.mappers.linkedin_connection_mapper import to_linkedin_connection_response
from app.repositories.company import company_repository
from app.repositories.people import linkedin_connection_repository, person_repository
from app.schemas.people.linkedin_connection_response import LinkedInConnectionResponse
from app.schemas.people.linkedin_import_response import LinkedInImportResponse
from app.schemas.people.linkedin_summary_response import LinkedInSummaryResponse
from app.services.people.connection_identity import connection_key, person_key
from app.services.people.connections_csv import parse_connections_csv
from app.services.people.connections_file import read_connections_text
from app.services.people.connections_file_error import ConnectionsFileError
from app.services.people.parsed_connections import ParsedConnections

logger = logging.getLogger(__name__)


def _parse(filename: str, content: bytes) -> ParsedConnections:
    return parse_connections_csv(read_connections_text(filename, content))


async def import_connections(user_id: uuid.UUID, filename: str, content: bytes) -> LinkedInImportResponse:
    """Replace the user's connections with the file's, all or nothing."""
    # Unzipping and parsing megabytes would otherwise stall every other request.
    parsed = await asyncio.to_thread(_parse, filename, content)
    if not parsed.rows:
        raise ConnectionsFileError(messages.NO_ROWS)
    imported_at = datetime.now(timezone.utc)
    rows = [{**row, "imported_at": imported_at} for row in parsed.rows]
    async with unit_of_work() as db:
        await linkedin_connection_repository.lock_for_user(db, user_id)
        await linkedin_connection_repository.delete_all(db, user_id)
        await linkedin_connection_repository.insert_all(db, user_id, rows)
    logger.info(
        "LinkedIn connections imported: user_id=%s imported=%d skipped=%d",
        user_id, len(rows), parsed.skipped,
    )
    return LinkedInImportResponse(imported=len(rows), skipped=parsed.skipped)


async def get_summary(db: AsyncSession, user_id: uuid.UUID) -> LinkedInSummaryResponse:
    count, imported_at = await linkedin_connection_repository.summary(db, user_id)
    return LinkedInSummaryResponse(count=count, imported_at=imported_at)


async def delete_connections(user_id: uuid.UUID) -> None:
    async with unit_of_work() as db:
        await linkedin_connection_repository.lock_for_user(db, user_id)
        await linkedin_connection_repository.delete_all(db, user_id)


async def list_at_company(
    db: AsyncSession, user_id: uuid.UUID, company_id: uuid.UUID,
) -> list[LinkedInConnectionResponse] | None:
    """``None`` when the company isn't the caller's."""
    company = await company_repository.get_by_id(db, company_id, user_id)
    if company is None:
        return None
    connections = await linkedin_connection_repository.list_at_company(db, user_id, company_key(company.name))
    if not connections:
        return []
    people = await person_repository.list_by_slugs_or_companies(
        db,
        user_id,
        slugs={c.linkedin_slug for c in connections if c.linkedin_slug},
        company_ids={company_id},
    )
    saved = {person_key(person): person.id for person in people}
    return [to_linkedin_connection_response(c, saved.get(connection_key(c))) for c in connections]
