"""The user manager the review-account commands create accounts through.

The same ``UserManager`` as sign-in and registration use, so the password policy (length and
the breached-password check) runs. Only the after-register hook differs: the account is
created already verified, and the reviewer's address gets no verification email.
"""
from typing import Optional

from fastapi import Request
from fastapi_users.db import SQLAlchemyUserDatabase
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import UserManager
from app.models.user.user import User


class ReviewUserManager(UserManager):
    async def on_after_register(self, user: User, request: Optional[Request] = None) -> None:
        return None


def build(db: AsyncSession) -> ReviewUserManager:
    return ReviewUserManager(SQLAlchemyUserDatabase(db, User))
