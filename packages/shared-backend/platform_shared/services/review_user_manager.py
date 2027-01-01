"""The user manager the review-account commands create accounts through.

The app's own ``UserManager`` (the one sign-in and registration use), so the password policy (length and the
breached-password check) runs. Two differences: the account is created already verified and the reviewer's
address gets no verification email (no after-register hook); and its user database flushes instead of
committing, so the caller can add the review marker and commit the account and the marker as one transaction.
"""
from __future__ import annotations

from collections.abc import Callable
from typing import Any

from fastapi import Request
from fastapi_users.db import SQLAlchemyUserDatabase
from sqlalchemy.ext.asyncio import AsyncSession


def build_review_user_manager_factory[ManagerT, UserT](
    manager_class: type[ManagerT], user_model: type[UserT],
) -> Callable[[AsyncSession], ManagerT]:
    """A ``build(db)`` that returns ``manager_class`` over a flushing user database, with no after-register hook."""

    class FlushingUserDatabase(SQLAlchemyUserDatabase[Any, Any]):
        async def create(self, create_dict: dict[str, Any]) -> Any:
            user = self.user_table(**create_dict)
            self.session.add(user)
            await self.session.flush()
            await self.session.refresh(user)
            return user

    class ReviewUserManager(manager_class):  # type: ignore[valid-type, misc]
        async def on_after_register(self, user: Any, request: Request | None = None) -> None:
            return None

    def build(db: AsyncSession) -> ManagerT:
        return ReviewUserManager(FlushingUserDatabase(db, user_model))  # type: ignore[call-arg]

    return build
