"""Boot guard: refuse to start against a pgvector too old for filtered ivfflat scans."""
from __future__ import annotations

from app.core.pgvector_constants import MIN_PGVECTOR_VERSION
from app.core.pgvector_version import supports_iterative_scans
from app.db.session import AsyncSessionLocal
from app.repositories.system import pgvector_repository


class PgvectorTooOldError(RuntimeError):
    """The database's pgvector extension is missing or older than the minimum."""


async def check_pgvector_version() -> None:
    """Raise ``PgvectorTooOldError`` unless the installed extension is >= the minimum.

    The discovery prefilter sets ``ivfflat.iterative_scan``; on pgvector < 0.8.0
    that setting does not exist, so the query would fail on the first scoring
    pass (or, were it skipped, silently return too few rows).
    """
    async with AsyncSessionLocal() as db:
        installed = await pgvector_repository.get_installed_version(db)
    minimum = ".".join(str(part) for part in MIN_PGVECTOR_VERSION)
    if installed is None:
        raise PgvectorTooOldError(
            f"The pgvector extension is not installed; discovery needs >= {minimum}. "
            "Run migrations, using a pgvector/pgvector image.",
        )
    if not supports_iterative_scans(installed):
        raise PgvectorTooOldError(
            f"pgvector {installed} is installed; discovery needs >= {minimum}. "
            "Use a newer pgvector/pgvector image, then run "
            "`ALTER EXTENSION vector UPDATE` in the database.",
        )
