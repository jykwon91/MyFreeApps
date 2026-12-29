"""User-row data access used by auth flows.

Mirrors apps/myjobhunter/backend/app/repositories/user/user_repo.py.
"""
import uuid

from sqlalchemy import delete, func, select, update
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


async def get_non_superuser_by_email(db: AsyncSession, email: str) -> User | None:
    """The account with this email (any capitals), unless it is a superuser, which is never returned."""
    result = await db.execute(
        select(User).where(func.lower(User.email) == email.lower(), User.is_superuser.is_(False))
    )
    return result.scalar_one_or_none()


async def set_non_superuser_active(db: AsyncSession, email: str, *, active: bool) -> bool:
    """Switch the account on or off; False when there is no such non-superuser account."""
    result = await db.execute(
        update(User)
        .where(func.lower(User.email) == email.lower(), User.is_superuser.is_(False))
        .values(is_active=active)
        .returning(User.id)
    )
    return result.scalar_one_or_none() is not None


async def delete_non_superuser(db: AsyncSession, email: str) -> uuid.UUID | None:
    """Delete the account (its lists, entries, corrections, sessions and error reports cascade).

    Returns its id, or None when there is no such non-superuser account.
    """
    result = await db.execute(
        delete(User)
        .where(func.lower(User.email) == email.lower(), User.is_superuser.is_(False))
        .returning(User.id)
    )
    return result.scalar_one_or_none()
