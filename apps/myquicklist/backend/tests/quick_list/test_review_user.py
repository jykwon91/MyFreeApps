"""The review account: repository queries, service, CLI entry points, sample notes, sign-in and delete."""
from __future__ import annotations

import secrets
import uuid
from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from fastapi_users.exceptions import InvalidPasswordException
from httpx import AsyncClient
from platform_shared.auth import user_manager
from platform_shared.core.auth_events import AuthEventType
from platform_shared.core.review_user_not_found_error import ReviewUserNotFoundError
from platform_shared.core.review_user_outcome import ReviewUserOutcome
from platform_shared.core.review_user_refused_error import ReviewUserRefusedError
from platform_shared.core.tracked_task import drain_tracked
from platform_shared.repositories import review_account_repo
from platform_shared.repositories.daily_quota_repo import get_daily_usage
from platform_shared.testing.fake_anthropic import FakeAnthropic, api_error
from quick_list_support import SignedIn, capture
from sqlalchemy import delete, func, select, text

from app import cli
from app.models.user.review_account import ReviewAccount
from app.core.category_status import CategoryStatus
from app.core.config import settings
from app.core.review_sample_entries import REVIEW_SAMPLE_ENTRIES
from app.db.session import unit_of_work
from app.models.quick_list.entry import Entry
from app.models.quick_list.quick_list import QuickList
from app.models.user.user import User
from app.repositories.user import user_repo
from app.services.categorizer import daily_cap_service
from app.services.user import review_user_service


def _throwaway_password() -> str:
    return secrets.token_urlsafe(24)


@pytest.fixture()
def email() -> str:
    return f"Review-{uuid.uuid4().hex[:10]}@example.com"


@pytest_asyncio.fixture(autouse=True)
async def _clean(email: str) -> AsyncIterator[None]:
    yield
    async with unit_of_work() as db:
        user = await user_repo.get_by_email_ci(db, email)
        if user is not None:
            await db.execute(text("DELETE FROM auth_events WHERE user_id = :uid"), {"uid": user.id})
            await daily_cap_service.delete_for_user(db, user.id)
            await db.execute(delete(User).where(User.id == user.id))


async def _count(model: type, user_id: uuid.UUID) -> int:
    async with unit_of_work() as db:
        result = await db.execute(select(func.count()).select_from(model).where(model.user_id == user_id))  # type: ignore[attr-defined]
        return int(result.scalar_one())


async def _load(email: str) -> User | None:
    async with unit_of_work() as db:
        return await user_repo.get_by_email_ci(db, email)


async def _make_superuser(email: str, *, superuser: bool = True) -> uuid.UUID:
    """A plain account with this email: a superuser by default, an ordinary user with ``superuser=False``."""
    user = User(
        id=uuid.uuid4(), email=email, hashed_password="x", is_active=True, is_verified=True, is_superuser=superuser,
    )
    async with unit_of_work() as db:
        db.add(user)
    return user.id


async def test_create_makes_an_ordinary_verified_account_through_the_password_policy(email: str) -> None:
    password = _throwaway_password()
    assert await review_user_service.create_review_user(email, password) == ReviewUserOutcome.CREATED

    user = await _load(email)
    assert user is not None
    assert user.email == email.lower()
    assert (user.is_superuser, user.is_active, user.is_verified, user.totp_enabled) == (False, True, True, False)
    assert user.hashed_password != password


async def test_create_refuses_a_weak_password(email: str) -> None:
    with pytest.raises(InvalidPasswordException):
        await review_user_service.create_review_user(email, "short")
    assert await _load(email) is None


async def test_create_refuses_a_breached_password(email: str, monkeypatch: pytest.MonkeyPatch) -> None:
    async def pwned(_password: str) -> bool:
        return True

    monkeypatch.setattr(settings, "hibp_enabled", True)
    monkeypatch.setattr(user_manager, "is_password_pwned", pwned)
    with pytest.raises(InvalidPasswordException):
        await review_user_service.create_review_user(email, _throwaway_password())
    assert await _load(email) is None


async def test_create_seeds_sorted_sample_notes_and_twice_adds_nothing(email: str, claude: FakeAnthropic) -> None:
    await review_user_service.create_review_user(email, _throwaway_password())
    user = await _load(email)
    assert user is not None
    first_entries = await _count(Entry, user.id)
    first_lists = await _count(QuickList, user.id)
    assert first_entries == len(REVIEW_SAMPLE_ENTRIES)

    async with unit_of_work() as db:
        rows = (await db.execute(select(Entry).where(Entry.user_id == user.id))).scalars().all()
        names = {row.id: row.name for row in (await db.execute(select(QuickList).where(QuickList.user_id == user.id))).scalars()}
    assert {row.category_status for row in rows} == {CategoryStatus.SORTED.value}
    assert {names[row.list_id] for row in rows} <= {sample.list_name for sample in REVIEW_SAMPLE_ENTRIES}

    assert await review_user_service.create_review_user(email, _throwaway_password()) == ReviewUserOutcome.EXISTS
    assert await _count(Entry, user.id) == first_entries
    assert await _count(QuickList, user.id) == first_lists
    assert claude.requests == []


async def test_an_existing_review_account_keeps_its_password(http: AsyncClient, email: str) -> None:
    password = _throwaway_password()
    await review_user_service.create_review_user(email, password)
    await review_user_service.create_review_user(email, _throwaway_password())

    response = await http.post("/auth/jwt/login", data={"username": email, "password": password})
    assert response.status_code == 200


async def test_the_review_account_signs_in_and_sees_its_sample_lists(http: AsyncClient, email: str) -> None:
    password = _throwaway_password()
    await review_user_service.create_review_user(email, password)
    response = await http.post("/auth/jwt/login", data={"username": email, "password": password})
    assert response.status_code == 200
    headers = {"Authorization": f"Bearer {response.json()['access_token']}"}

    lists = await http.get("/lists", headers=headers)
    groceries = next(row for row in lists.json() if row["name"] == "Groceries")
    assert groceries["open_count"] == sum(1 for s in REVIEW_SAMPLE_ENTRIES if s.list_name == "Groceries")


async def test_disable_blocks_sign_in_and_a_live_token(http: AsyncClient, email: str) -> None:
    password = _throwaway_password()
    await review_user_service.create_review_user(email, password)
    login = await http.post("/auth/jwt/login", data={"username": email, "password": password})
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    assert (await http.get("/lists", headers=headers)).status_code == 200

    await review_user_service.disable_review_user(email.upper())

    user = await _load(email)
    assert user is not None and user.is_active is False
    assert (await http.get("/lists", headers=headers)).status_code == 401
    again = await http.post("/auth/jwt/login", data={"username": email, "password": password})
    assert again.status_code == 400


async def test_delete_removes_the_account_everything_it_owns_and_its_counter(
    http: AsyncClient, email: str, claude: FakeAnthropic,
) -> None:
    password = _throwaway_password()
    await review_user_service.create_review_user(email, password)
    login = await http.post("/auth/jwt/login", data={"username": email, "password": password})
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    user = await _load(email)
    assert user is not None
    claude.reply = lambda _body: api_error(500, "api_error")
    await capture(http, SignedIn(user=user, headers=headers), "one more note")
    await drain_tracked()
    async with unit_of_work() as db:
        assert await get_daily_usage(db, bucket=daily_cap_service.user_bucket(user.id)) == 1

    await review_user_service.delete_review_user(email)

    assert await _load(email) is None
    for model in (QuickList, Entry):
        assert await _count(model, user.id) == 0
    async with unit_of_work() as db:
        assert await get_daily_usage(db, bucket=daily_cap_service.user_bucket(user.id)) == 0


async def test_commands_refuse_the_operator_address_and_any_superuser(
    email: str, monkeypatch: pytest.MonkeyPatch,
) -> None:
    owner_id = await _make_superuser(email)
    for command in (
        review_user_service.disable_review_user,
        review_user_service.delete_review_user,
    ):
        with pytest.raises(ReviewUserRefusedError):
            await command(email)
    with pytest.raises(ReviewUserRefusedError):
        await review_user_service.create_review_user(email, _throwaway_password())
    user = await _load(email)
    assert user is not None and user.id == owner_id and user.is_active is True

    seed = f"seed-{uuid.uuid4().hex[:8]}@example.com"
    monkeypatch.setattr(settings, "seed_user_email", seed.upper())
    for command in (review_user_service.disable_review_user, review_user_service.delete_review_user):
        with pytest.raises(ReviewUserRefusedError):
            await command(seed)
    with pytest.raises(ReviewUserRefusedError):
        await review_user_service.create_review_user(seed, _throwaway_password())
    assert await _load(seed) is None


async def test_the_repository_reaches_only_marked_non_superusers(email: str) -> None:
    await _make_superuser(email)
    async with unit_of_work() as db:
        owner = await user_repo.get_by_email_ci(db, email)
        assert owner is not None
        assert await review_account_repo.set_active(db, ReviewAccount, owner.id, active=False, user_model=User) is False
        # Even a marked superuser is out of reach.
        await review_account_repo.mark(db, ReviewAccount, owner.id)
        assert await review_account_repo.set_active(db, ReviewAccount, owner.id, active=False, user_model=User) is False
    user = await _load(email)
    assert user is not None and user.is_active is True


async def test_the_repository_refuses_to_switch_an_unmarked_non_superuser(email: str) -> None:
    await _make_superuser(email, superuser=False)
    async with unit_of_work() as db:
        user = await user_repo.get_by_email_ci(db, email)
        assert user is not None
        assert await review_account_repo.set_active(db, ReviewAccount, user.id, active=False, user_model=User) is False
    after = await _load(email)
    assert after is not None and after.is_active is True


async def test_a_failed_marker_write_leaves_no_account_behind(email: str, monkeypatch: pytest.MonkeyPatch) -> None:
    async def fail(_db: object, _model: object, _user_id: uuid.UUID) -> None:
        raise RuntimeError("the marker could not be written")

    monkeypatch.setattr(review_account_repo, "mark", fail)
    with pytest.raises(RuntimeError):
        await review_user_service.create_review_user(email, _throwaway_password())
    assert await _load(email) is None


async def test_an_ordinary_non_superuser_is_refused_by_every_command(email: str) -> None:
    await _make_superuser(email, superuser=False)
    for command in (
        review_user_service.disable_review_user,
        review_user_service.enable_review_user,
        review_user_service.delete_review_user,
    ):
        with pytest.raises(ReviewUserRefusedError, match="not a review account"):
            await command(email)
    with pytest.raises(ReviewUserRefusedError, match="not a review account"):
        await review_user_service.create_review_user(email, _throwaway_password())
    user = await _load(email)
    assert user is not None and user.is_active is True


async def test_the_review_marker_is_written_and_goes_with_the_user(email: str) -> None:
    await review_user_service.create_review_user(email, _throwaway_password())
    user = await _load(email)
    assert user is not None
    async with unit_of_work() as db:
        assert await review_account_repo.is_review_account(db, ReviewAccount, user.id) is True
    await review_user_service.delete_review_user(email)
    async with unit_of_work() as db:
        assert await review_account_repo.is_review_account(db, ReviewAccount, user.id) is False


async def test_create_on_a_disabled_account_says_so_and_enable_turns_it_back_on(email: str) -> None:
    await review_user_service.create_review_user(email, _throwaway_password())
    await review_user_service.disable_review_user(email)

    again = await review_user_service.create_review_user(email, _throwaway_password())
    assert again == ReviewUserOutcome.EXISTS_DISABLED
    user = await _load(email)
    assert user is not None and user.is_active is False

    await review_user_service.enable_review_user(email)
    user = await _load(email)
    assert user is not None and user.is_active is True


async def test_delete_runs_the_shared_deletion_and_writes_the_account_deleted_event(email: str) -> None:
    await review_user_service.create_review_user(email, _throwaway_password())
    user = await _load(email)
    assert user is not None

    await review_user_service.delete_review_user(email)

    async with unit_of_work() as db:
        events = await db.execute(
            text("SELECT count(*) FROM auth_events WHERE user_id = :uid AND event_type = :kind"),
            {"uid": user.id, "kind": AuthEventType.ACCOUNT_DELETED},
        )
        assert events.scalar_one() == 1
        await db.execute(text("DELETE FROM auth_events WHERE user_id = :uid"), {"uid": user.id})


async def test_disable_and_delete_of_an_unknown_address_are_not_found(email: str) -> None:
    with pytest.raises(ReviewUserNotFoundError):
        await review_user_service.disable_review_user(email)
    with pytest.raises(ReviewUserNotFoundError):
        await review_user_service.delete_review_user(email)


def _prompting(*answers: str):
    queue = list(answers)
    asked: list[str] = []

    def prompt(label: str) -> str:
        asked.append(label)
        return queue.pop(0)

    return prompt, asked


async def test_the_cli_creates_disables_and_deletes_with_a_hidden_prompt(
    email: str, capsys: pytest.CaptureFixture[str],
) -> None:
    password = _throwaway_password()
    prompt, asked = _prompting(password, password)

    assert await cli.run(["create-review-user", "--email", email], prompt) == 0
    assert len(asked) == 2
    assert await cli.run(["disable-review-user", "--email", email]) == 0
    assert (await _load(email)).is_active is False  # type: ignore[union-attr]
    assert await cli.run(["delete-review-user", "--email", email]) == 0
    assert await _load(email) is None
    assert password not in capsys.readouterr().out


async def test_the_cli_creates_nothing_when_the_two_entries_differ(email: str) -> None:
    prompt, _ = _prompting(_throwaway_password(), _throwaway_password())
    assert await cli.run(["create-review-user", "--email", email], prompt) == 1
    assert await _load(email) is None


async def test_the_cli_reports_a_refusal_without_a_traceback(email: str, capsys: pytest.CaptureFixture[str]) -> None:
    await _make_superuser(email)
    assert await cli.run(["delete-review-user", "--email", email]) == 1
    assert "superuser" in capsys.readouterr().out
    assert await _load(email) is not None


async def test_the_cli_has_no_password_argument() -> None:
    with pytest.raises(SystemExit):
        await cli.run(["create-review-user", "--email", "a@example.com", "--password", "x"])
