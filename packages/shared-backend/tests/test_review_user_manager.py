"""``build_review_user_manager_factory``: the manager MyQuickList and MyFoodLog create review accounts through."""
from __future__ import annotations

from typing import Any
from unittest.mock import AsyncMock, MagicMock

from platform_shared.services.review_user_manager import build_review_user_manager_factory


class _User:
    def __init__(self, **fields: Any) -> None:
        self.fields = fields


class _AppUserManager:
    """Stands in for an app's ``UserManager``: it keeps the user database it is given and records the register hook."""

    def __init__(self, user_db: Any) -> None:
        self.user_db = user_db
        self.registered: list[Any] = []

    async def on_after_register(self, user: Any, request: Any = None) -> None:
        self.registered.append(user)


def _session() -> MagicMock:
    session = MagicMock()
    session.add = MagicMock()
    session.flush = AsyncMock()
    session.refresh = AsyncMock()
    session.commit = AsyncMock()
    return session


def test_the_built_manager_is_the_apps_own_manager_over_the_given_session() -> None:
    session = _session()

    manager = build_review_user_manager_factory(_AppUserManager, _User)(session)

    assert isinstance(manager, _AppUserManager)
    assert manager.user_db.session is session


async def test_the_user_database_flushes_and_never_commits_so_the_caller_owns_the_transaction() -> None:
    session = _session()
    manager = build_review_user_manager_factory(_AppUserManager, _User)(session)

    user = await manager.user_db.create({"email": "reviewer@example.com"})

    assert isinstance(user, _User)
    assert user.fields == {"email": "reviewer@example.com"}
    session.add.assert_called_once_with(user)
    session.flush.assert_awaited_once()
    session.refresh.assert_awaited_once_with(user)
    session.commit.assert_not_awaited()


async def test_no_after_register_hook_runs_so_the_reviewer_address_gets_no_email() -> None:
    manager = build_review_user_manager_factory(_AppUserManager, _User)(_session())

    assert await manager.on_after_register(_User()) is None

    assert manager.registered == []


def test_each_call_to_the_factory_gives_an_independent_builder() -> None:
    first = build_review_user_manager_factory(_AppUserManager, _User)
    second = build_review_user_manager_factory(_AppUserManager, _User)

    assert type(first(_session())) is not type(second(_session()))
