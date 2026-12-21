"""Reads the installed pgvector extension version."""
from __future__ import annotations

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession


async def get_installed_version(db: AsyncSession) -> str | None:
    """The version ``CREATE EXTENSION vector`` installed in this database, or None."""
    result = await db.execute(text("SELECT extversion FROM pg_extension WHERE extname = 'vector'"))
    return result.scalar_one_or_none()
