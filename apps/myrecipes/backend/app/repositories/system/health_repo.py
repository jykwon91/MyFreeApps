from sqlalchemy import text

from app.db.session import AsyncSessionLocal


async def ping_database() -> None:
    """Raise if the database can't answer a trivial query."""
    async with AsyncSessionLocal() as db:
        await db.execute(text("SELECT 1"))
