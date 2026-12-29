"""User-row data access used by auth flows.

Mirrors apps/myjobhunter/backend/app/repositories/user/user_repo.py.
"""
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.repositories.user_repo import (
    get_by_email as _shared_get_by_email,
    get_by_email_ci as _shared_get_by_email_ci,
    get_by_id as _shared_get_by_id,
)

from app.models.user.user import User


async def get_by_id(db: AsyncSession, user_id: uuid.UUID) -> User | None:
    return await _shared_get_by_id(db, user_id, user_model=User)


async def get_by_email(db: AsyncSession, email: str) -> User | None:
    return await _shared_get_by_email(db, email, user_model=User)


async def get_by_email_ci(db: AsyncSession, email: str) -> User | None:
    return await _shared_get_by_email_ci(db, email, user_model=User)


async def create_seed_user(
    db: AsyncSession,
    *,
    email: str,
    hashed_password: str,
) -> User:
    """Insert the single operator user. Called only when the user doesn't exist yet."""
    user = User(
        email=email,
        hashed_password=hashed_password,
        is_active=True,
        is_superuser=True,
        is_verified=True,  # Single-user: no email verification flow needed on seed
        display_name="Operator",
    )
    db.add(user)
    await db.flush()
    return user

