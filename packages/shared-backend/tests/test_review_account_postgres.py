"""The shared review-account pieces on a real Postgres: marker repository, commands, daily cap.

Each test gets its own schema, dropped when it ends. The app's user table is stood in by ``user``
(the table ``ReviewAccount`` references); the account-deletion step is faked, since the apps run the real
one in their own suites.
"""
from __future__ import annotations

import uuid
from collections.abc import AsyncIterator, Callable
from contextlib import AbstractAsyncContextManager, asynccontextmanager
from dataclasses import dataclass
from typing import Any

import pytest
import pytest_asyncio
from sqlalchemy import Boolean, Column, ForeignKey, String, Table, insert, select, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker, create_async_engine

from sqlalchemy.orm import Mapped, mapped_column

from platform_shared.core.review_user_not_found_error import ReviewUserNotFoundError
from platform_shared.core.review_user_outcome import ReviewUserOutcome
from platform_shared.core.review_user_refused_error import ReviewUserRefusedError
from platform_shared.core.review_user_row import ReviewUserRow
from platform_shared.core.review_user_setup import ReviewUserSetup
from platform_shared.db.base import Base
from platform_shared.db.models.daily_usage_counter import DailyUsageCounter
from platform_shared.db.models.review_account import ReviewAccountMixin
from platform_shared.repositories import review_account_repo
from platform_shared.repositories.daily_quota_repo import get_daily_usage
from platform_shared.services import review_user_service as service_module
from platform_shared.services import user_daily_cap_service
from platform_shared.services.review_user_service import ReviewUserService
from tests.postgres_test_url import postgres_test_url

_OPERATOR = "owner@example.com"
_REVIEWER = "Reviewer@example.com"

# The app's user table. It joins the shared metadata, as an app's own does, so ``ReviewAccount``'s foreign key
# resolves for every test that creates the shared tables.
_users = Table(
    "user", Base.metadata,
    Column("id", UUID(as_uuid=True), primary_key=True),
    Column("email", String(320), nullable=False, unique=True),
    Column("is_active", Boolean, nullable=False, default=True),
    Column("is_superuser", Boolean, nullable=False, default=False),
)


class ReviewAccount(ReviewAccountMixin, Base):
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("user.id", ondelete="CASCADE"), primary_key=True,
    )


class _UserModel(Base):
    """The app's user model: ``set_active`` reads ``id``, ``is_superuser`` and ``is_active`` off it."""

    __table__ = _users


UnitOfWork = Callable[[], AbstractAsyncContextManager[AsyncSession]]


@dataclass
class _Row:
    id: uuid.UUID
    email: str
    is_active: bool
    is_superuser: bool


@pytest_asyncio.fixture()
async def engine() -> AsyncIterator[AsyncEngine]:
    url = postgres_test_url()
    schema = f"review_account_{uuid.uuid4().hex[:12]}"
    admin = create_async_engine(url)
    async with admin.begin() as conn:
        await conn.execute(text(f'CREATE SCHEMA "{schema}"'))
    built = create_async_engine(url, connect_args={"server_settings": {"search_path": schema}})
    try:
        async with built.begin() as conn:
            await conn.run_sync(_users.create)
            await conn.run_sync(ReviewAccount.__table__.create)
            await conn.run_sync(DailyUsageCounter.__table__.create)
        yield built
    finally:
        await built.dispose()
        async with admin.begin() as conn:
            await conn.execute(text(f'DROP SCHEMA "{schema}" CASCADE'))
        await admin.dispose()


@pytest.fixture()
def unit_of_work(engine: AsyncEngine) -> UnitOfWork:
    sessions = async_sessionmaker(engine, expire_on_commit=False)

    @asynccontextmanager
    async def _unit_of_work() -> AsyncIterator[AsyncSession]:
        async with sessions() as session:
            yield session
            await session.commit()

    return _unit_of_work


async def _add_user(
    unit_of_work: UnitOfWork, email: str, *, superuser: bool = False, active: bool = True,
) -> uuid.UUID:
    user_id = uuid.uuid4()
    async with unit_of_work() as db:
        await db.execute(insert(_users).values(id=user_id, email=email, is_active=active, is_superuser=superuser))
    return user_id


async def _is_active(unit_of_work: UnitOfWork, user_id: uuid.UUID) -> bool:
    async with unit_of_work() as db:
        return (await db.execute(select(_users.c.is_active).where(_users.c.id == user_id))).scalar_one()


class _Recorder:
    def __init__(self) -> None:
        self.created: list[str] = []
        self.seeded: list[uuid.UUID] = []
        self.after_commit_ran = 0


@pytest.fixture()
def recorder() -> _Recorder:
    return _Recorder()


@pytest.fixture()
def review(engine: AsyncEngine, unit_of_work: UnitOfWork, recorder: _Recorder) -> ReviewUserService:
    sessions = async_sessionmaker(engine, expire_on_commit=False)

    async def find(db: AsyncSession, email: str) -> _Row | None:
        row = (await db.execute(select(_users).where(_users.c.email.ilike(email)))).first()
        return None if row is None else _Row(row.id, row.email, row.is_active, row.is_superuser)

    async def create_user(db: AsyncSession, email: str, password: str) -> _Row:
        assert password, "the password reaches the app's manager"
        recorder.created.append(email)
        user_id = uuid.uuid4()
        await db.execute(insert(_users).values(id=user_id, email=email, is_active=True, is_superuser=False))
        return _Row(user_id, email, True, False)

    async def seed(_db: AsyncSession, user_id: uuid.UUID) -> None:
        recorder.seeded.append(user_id)

    async def prepare_deletion(_db: AsyncSession, _user: Any) -> None:
        return None

    return ReviewUserService(
        ReviewUserSetup(
            user_model=_UserModel,
            review_account_model=ReviewAccount,
            unit_of_work=unit_of_work,
            new_session=sessions,
            operator_email=lambda: _OPERATOR,
            find_user_by_email_ci=find,
            create_user=create_user,
            seed_sample_data=seed,
            prepare_deletion=prepare_deletion,
        ),
    )


async def test_mark_is_idempotent_and_identifies_the_account(unit_of_work: UnitOfWork) -> None:
    user_id = await _add_user(unit_of_work, _REVIEWER)
    other = await _add_user(unit_of_work, "someone@example.com")

    async with unit_of_work() as db:
        await review_account_repo.mark(db, ReviewAccount, user_id)
        await review_account_repo.mark(db, ReviewAccount, user_id)
    async with unit_of_work() as db:
        assert await review_account_repo.is_review_account(db, ReviewAccount, user_id)
        assert not await review_account_repo.is_review_account(db, ReviewAccount, other)


async def test_set_active_only_switches_a_marked_non_superuser(unit_of_work: UnitOfWork) -> None:
    reviewer = await _add_user(unit_of_work, _REVIEWER)
    ordinary = await _add_user(unit_of_work, "someone@example.com")
    superuser = await _add_user(unit_of_work, "root@example.com", superuser=True)
    async with unit_of_work() as db:
        await review_account_repo.mark(db, ReviewAccount, reviewer)
        await review_account_repo.mark(db, ReviewAccount, superuser)

    async with unit_of_work() as db:
        assert await review_account_repo.set_active(db, ReviewAccount, reviewer, active=False, user_model=_UserModel)
        assert not await review_account_repo.set_active(db, ReviewAccount, ordinary, active=False, user_model=_UserModel)
        assert not await review_account_repo.set_active(db, ReviewAccount, superuser, active=False, user_model=_UserModel)
    assert not await _is_active(unit_of_work, reviewer)
    assert await _is_active(unit_of_work, ordinary)
    assert await _is_active(unit_of_work, superuser)


async def test_create_makes_the_account_marks_it_and_seeds_it_again_on_rerun(
    review: ReviewUserService, unit_of_work: UnitOfWork, recorder: _Recorder,
) -> None:
    assert await review.create_review_user(f"  {_REVIEWER}  ", "pw") is ReviewUserOutcome.CREATED
    assert recorder.created == [_REVIEWER.lower()]
    async with unit_of_work() as db:
        user_id = (await db.execute(select(_users.c.id))).scalar_one()
        assert await review_account_repo.is_review_account(db, ReviewAccount, user_id)

    assert await review.create_review_user(_REVIEWER, "other") is ReviewUserOutcome.EXISTS
    assert recorder.created == [_REVIEWER.lower()]
    assert recorder.seeded == [user_id, user_id]


async def test_create_reports_a_switched_off_account_and_leaves_it_off(
    review: ReviewUserService, unit_of_work: UnitOfWork,
) -> None:
    await review.create_review_user(_REVIEWER, "pw")
    await review.disable_review_user(_REVIEWER.upper())

    assert await review.create_review_user(_REVIEWER, "pw") is ReviewUserOutcome.EXISTS_DISABLED
    await review.enable_review_user(_REVIEWER)
    async with unit_of_work() as db:
        user_id = (await db.execute(select(_users.c.id))).scalar_one()
    assert await _is_active(unit_of_work, user_id)


@pytest.mark.parametrize("command", ["create", "disable", "enable", "delete"])
async def test_every_command_refuses_the_operator(review: ReviewUserService, command: str) -> None:
    with pytest.raises(ReviewUserRefusedError, match="operator"):
        await _run(review, command, _OPERATOR.upper())


@pytest.mark.parametrize("command", ["create", "disable", "enable", "delete"])
async def test_every_command_refuses_a_superuser_and_an_unmarked_account(
    review: ReviewUserService, unit_of_work: UnitOfWork, command: str,
) -> None:
    superuser = await _add_user(unit_of_work, "root@example.com", superuser=True)
    await _add_user(unit_of_work, "someone@example.com")
    async with unit_of_work() as db:
        await review_account_repo.mark(db, ReviewAccount, superuser)

    with pytest.raises(ReviewUserRefusedError, match="superuser"):
        await _run(review, command, "root@example.com")
    with pytest.raises(ReviewUserRefusedError, match="not a review account"):
        await _run(review, command, "someone@example.com")


@pytest.mark.parametrize("command", ["disable", "enable", "delete"])
async def test_a_command_on_an_unknown_address_is_not_found(review: ReviewUserService, command: str) -> None:
    with pytest.raises(ReviewUserNotFoundError):
        await _run(review, command, "nobody@example.com")


class _AsyncCallable:
    """Starlette awaits an object with ``async def __call__``; ``iscoroutinefunction`` on it says no."""

    def __init__(self, recorder: _Recorder) -> None:
        self._recorder = recorder

    async def __call__(self) -> None:
        self._recorder.after_commit_ran += 1


def _sync_after_commit(recorder: _Recorder) -> Callable[[], None]:
    def after_commit() -> None:
        recorder.after_commit_ran += 1

    return after_commit


@pytest.mark.parametrize("make", [_sync_after_commit, _AsyncCallable], ids=["sync function", "async __call__ object"])
async def test_delete_runs_the_after_commit_work_once_the_transaction_committed(
    review: ReviewUserService,
    unit_of_work: UnitOfWork,
    recorder: _Recorder,
    monkeypatch: pytest.MonkeyPatch,
    make: Callable[[_Recorder], Callable[[], object]],
) -> None:
    await review.create_review_user(_REVIEWER, "pw")

    async def delete_and_defer(db: AsyncSession, user: ReviewUserRow, *_args: object, **_kwargs: object) -> object:
        await db.execute(_users.delete().where(_users.c.id == user.id))
        assert recorder.after_commit_ran == 0
        return make(recorder)

    monkeypatch.setattr(service_module, "delete_account_and_erase_history", delete_and_defer)

    await review.delete_review_user(_REVIEWER)

    assert recorder.after_commit_ran == 1
    async with unit_of_work() as db:
        assert (await db.execute(select(_users.c.id))).first() is None
        assert (await db.execute(select(ReviewAccount.user_id))).first() is None


async def test_a_review_account_gets_the_lower_cap_and_others_the_regular_one(
    unit_of_work: UnitOfWork,
) -> None:
    reviewer = await _add_user(unit_of_work, _REVIEWER)
    ordinary = await _add_user(unit_of_work, "someone@example.com")
    async with unit_of_work() as db:
        await review_account_repo.mark(db, ReviewAccount, reviewer)

    async def spend(user_id: uuid.UUID) -> list[bool]:
        async with unit_of_work() as db:
            return [
                await user_daily_cap_service.try_charge(db, ReviewAccount, user_id, bucket=f"app:user:{user_id}", cap=3, review_cap=1)
                for _ in range(4)
            ]

    assert await spend(reviewer) == [True, False, False, False]
    assert await spend(ordinary) == [True, True, True, False]
    async with unit_of_work() as db:
        assert await get_daily_usage(db, bucket=f"app:user:{reviewer}") == 1


async def _run(review: ReviewUserService, command: str, email: str) -> object:
    if command == "create":
        return await review.create_review_user(email, "pw")
    return await getattr(review, f"{command}_review_user")(email)
