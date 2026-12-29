"""The user manager the review-account commands create accounts through.

The same ``UserManager`` as sign-in and registration use, so the password policy (length and
the breached-password check) runs. Two differences: the account is created already verified,
and the reviewer's address gets no verification email (no after-register hook); and its user
database flushes instead of committing, so the caller can add the review marker and commit
the account and the marker as one transaction.
"""
from typing import Any, Optional

from fastapi import Request
from fastapi_users.db import SQLAlchemyUserDatabase
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import UserManager
from app.models.user.user import User


class _FlushingUserDatabase(SQLAlchemyUserDatabase[User, Any]):
    async def create(self, create_dict: dict[str, Any]) -> User:
        user = self.user_table(**create_dict)
        self.session.add(user)
        await self.session.flush()
        await self.session.refresh(user)
        return user


class ReviewUserManager(UserManager):
    async def on_after_register(self, user: User, request: Optional[Request] = None) -> None:
        return None


def build(db: AsyncSession) -> ReviewUserManager:
    return ReviewUserManager(_FlushingUserDatabase(db, User))
