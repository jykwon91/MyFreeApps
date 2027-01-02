"""The review account: created through the password policy with sample recipes, capped lower, and deleted whole."""
from __future__ import annotations

import secrets
import uuid
from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from fastapi_users.exceptions import InvalidPasswordException
from httpx import ASGITransport, AsyncClient
from platform_shared.core.auth_events import AuthEventType
from platform_shared.core.review_user_not_found_error import ReviewUserNotFoundError
from platform_shared.core.review_user_outcome import ReviewUserOutcome
from platform_shared.core.review_user_refused_error import ReviewUserRefusedError
from platform_shared.repositories import review_account_repo
from platform_shared.repositories.daily_quota_repo import get_daily_usage
from sqlalchemy import delete, func, select, text

from app import cli
from app.models.user.review_account import ReviewAccount
from app.core.config import settings
from app.core.review_sample_data import REVIEW_SAMPLE_RECIPES
from app.db.session import unit_of_work
from app.main import app
from app.models.recipe.recipe import Recipe
from app.models.recipe.recipe_ingredient import RecipeIngredient
from app.models.recipe.recipe_step import RecipeStep
from app.models.recipe.recipe_version import RecipeVersion
from app.models.user.user import User
from app.repositories.user import user_repo
from app.services.recipe import daily_cap_service
from app.services.user import review_user_service


def _password() -> str:
    return secrets.token_urlsafe(24)


@pytest.fixture()
def email() -> str:
    return f"Review-{uuid.uuid4().hex[:10]}@example.com"


@pytest_asyncio.fixture()
async def http() -> AsyncIterator[AsyncClient]:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        yield client


@pytest_asyncio.fixture(autouse=True)
async def _clean(email: str) -> AsyncIterator[None]:
    yield
    async with unit_of_work() as db:
        user = await user_repo.get_by_email_ci(db, email)
        if user is not None:
            await db.execute(text("DELETE FROM auth_events WHERE user_id = :uid"), {"uid": user.id})
            await daily_cap_service.delete_for_user(db, user.id)
            await db.execute(delete(User).where(User.id == user.id))


async def _load(email: str) -> User | None:
    async with unit_of_work() as db:
        return await user_repo.get_by_email_ci(db, email)


async def _count(model: type, user_id: uuid.UUID) -> int:
    async with unit_of_work() as db:
        result = await db.execute(select(func.count()).select_from(model).where(model.user_id == user_id))  # type: ignore[attr-defined]
        return int(result.scalar_one())


async def _make_account(email: str, *, superuser: bool) -> uuid.UUID:
    user = User(id=uuid.uuid4(), email=email, hashed_password="x", is_active=True, is_verified=True, is_superuser=superuser)
    async with unit_of_work() as db:
        db.add(user)
    return user.id


async def test_create_makes_an_ordinary_verified_marked_account(email: str) -> None:
    password = _password()
    assert await review_user_service.create_review_user(email, password) == ReviewUserOutcome.CREATED

    user = await _load(email)
    assert user is not None
    assert user.email == email.lower()
    assert (user.is_superuser, user.is_active, user.is_verified, user.totp_enabled) == (False, True, True, False)
    assert user.hashed_password != password
    async with unit_of_work() as db:
        assert await review_account_repo.is_review_account(db, ReviewAccount, user.id) is True


async def test_create_refuses_a_weak_password(email: str) -> None:
    with pytest.raises(InvalidPasswordException):
        await review_user_service.create_review_user(email, "short")
    assert await _load(email) is None


async def test_create_seeds_neutral_sample_recipes_and_twice_adds_nothing(email: str) -> None:
    await review_user_service.create_review_user(email, _password())
    user = await _load(email)
    assert user is not None
    assert await _count(Recipe, user.id) == len(REVIEW_SAMPLE_RECIPES)
    assert await _count(RecipeVersion, user.id) == len(REVIEW_SAMPLE_RECIPES)
    async with unit_of_work() as db:
        titles = (await db.execute(select(Recipe.title).where(Recipe.user_id == user.id))).scalars().all()
        ingredients = (await db.execute(select(func.count()).select_from(RecipeIngredient))).scalar_one()
        steps = (await db.execute(select(func.count()).select_from(RecipeStep))).scalar_one()
    assert sorted(titles) == sorted(sample.title for sample in REVIEW_SAMPLE_RECIPES)
    assert ingredients >= sum(len(s.ingredients) for s in REVIEW_SAMPLE_RECIPES)
    assert steps >= sum(len(s.steps) for s in REVIEW_SAMPLE_RECIPES)

    assert await review_user_service.create_review_user(email, _password()) == ReviewUserOutcome.EXISTS
    assert await _count(Recipe, user.id) == len(REVIEW_SAMPLE_RECIPES)


async def test_the_review_account_signs_in_and_sees_its_recipes(http: AsyncClient, email: str) -> None:
    password = _password()
    await review_user_service.create_review_user(email, password)
    login = await http.post("/auth/jwt/login", data={"username": email, "password": password})
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    mine = await http.get("/recipes", params={"owner": "me"}, headers=headers)
    assert sorted(item["title"] for item in mine.json()["items"]) == sorted(s.title for s in REVIEW_SAMPLE_RECIPES)


async def test_the_sample_recipes_are_private_so_no_one_else_can_read_them(
    http: AsyncClient, email: str,
) -> None:
    password = _password()
    await review_user_service.create_review_user(email, password)
    async with unit_of_work() as db:
        rows = (await db.execute(select(Recipe.id, Recipe.visibility).where(Recipe.id.in_([s.recipe_id for s in REVIEW_SAMPLE_RECIPES])))).all()
    assert {visibility for _, visibility in rows} == {"private"}
    sample_id = REVIEW_SAMPLE_RECIPES[0].recipe_id

    assert (await http.get(f"/recipes/{sample_id}")).status_code == 404
    assert (await http.get("/recipes", params={"search": REVIEW_SAMPLE_RECIPES[0].title})).json()["total"] == 0

    login = await http.post("/auth/jwt/login", data={"username": email, "password": password})
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    assert (await http.get(f"/recipes/{sample_id}", headers=headers)).status_code == 200


async def test_an_existing_review_account_keeps_its_password(http: AsyncClient, email: str) -> None:
    password = _password()
    await review_user_service.create_review_user(email, password)
    await review_user_service.create_review_user(email, _password())
    assert (await http.post("/auth/jwt/login", data={"username": email, "password": password})).status_code == 200


async def test_disable_blocks_sign_in_and_a_live_token_and_enable_restores_it(http: AsyncClient, email: str) -> None:
    password = _password()
    await review_user_service.create_review_user(email, password)
    login = await http.post("/auth/jwt/login", data={"username": email, "password": password})
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    assert (await http.get("/recipes", params={"owner": "me"}, headers=headers)).status_code == 200

    await review_user_service.disable_review_user(email.upper())
    assert (await http.get("/recipes", params={"owner": "me"}, headers=headers)).status_code == 401
    assert (await http.post("/auth/jwt/login", data={"username": email, "password": password})).status_code == 400
    assert await review_user_service.create_review_user(email, _password()) == ReviewUserOutcome.EXISTS_DISABLED

    await review_user_service.enable_review_user(email)
    assert (await http.post("/auth/jwt/login", data={"username": email, "password": password})).status_code == 200


async def test_delete_removes_the_account_its_recipes_its_counter_and_writes_the_event(email: str) -> None:
    await review_user_service.create_review_user(email, _password())
    user = await _load(email)
    assert user is not None
    async with unit_of_work() as db:
        assert await daily_cap_service.try_charge(db, user.id) is True
        assert await get_daily_usage(db, bucket=daily_cap_service.user_bucket(user.id)) == 1

    await review_user_service.delete_review_user(email)

    assert await _load(email) is None
    for model in (Recipe, RecipeVersion):
        assert await _count(model, user.id) == 0
    async with unit_of_work() as db:
        assert await get_daily_usage(db, bucket=daily_cap_service.user_bucket(user.id)) == 0
        assert await review_account_repo.is_review_account(db, ReviewAccount, user.id) is False
        events = await db.execute(
            text("SELECT count(*) FROM auth_events WHERE user_id = :uid AND event_type = :kind"),
            {"uid": user.id, "kind": AuthEventType.ACCOUNT_DELETED},
        )
        assert events.scalar_one() == 1
        await db.execute(text("DELETE FROM auth_events WHERE user_id = :uid"), {"uid": user.id})


async def test_commands_refuse_any_superuser_the_seed_admin_and_ordinary_accounts(
    email: str, monkeypatch: pytest.MonkeyPatch,
) -> None:
    owner_id = await _make_account(email, superuser=True)
    for command in (review_user_service.disable_review_user, review_user_service.delete_review_user):
        with pytest.raises(ReviewUserRefusedError):
            await command(email)
    with pytest.raises(ReviewUserRefusedError):
        await review_user_service.create_review_user(email, _password())
    user = await _load(email)
    assert user is not None and user.id == owner_id and user.is_active is True

    seed = f"seed-{uuid.uuid4().hex[:8]}@example.com"
    monkeypatch.setattr(settings, "seed_admin_email", seed.upper())
    for command in (review_user_service.disable_review_user, review_user_service.delete_review_user):
        with pytest.raises(ReviewUserRefusedError):
            await command(seed)
    with pytest.raises(ReviewUserRefusedError):
        await review_user_service.create_review_user(seed, _password())
    assert await _load(seed) is None


async def test_an_ordinary_non_superuser_is_refused_by_every_command(email: str) -> None:
    await _make_account(email, superuser=False)
    for command in (
        review_user_service.disable_review_user,
        review_user_service.enable_review_user,
        review_user_service.delete_review_user,
    ):
        with pytest.raises(ReviewUserRefusedError, match="not a review account"):
            await command(email)
    with pytest.raises(ReviewUserRefusedError, match="not a review account"):
        await review_user_service.create_review_user(email, _password())
    user = await _load(email)
    assert user is not None and user.is_active is True


async def test_a_failed_marker_write_leaves_no_account_behind(email: str, monkeypatch: pytest.MonkeyPatch) -> None:
    async def fail(_db: object, _model: object, _user_id: uuid.UUID) -> None:
        raise RuntimeError("the marker could not be written")

    monkeypatch.setattr(review_account_repo, "mark", fail)
    with pytest.raises(RuntimeError):
        await review_user_service.create_review_user(email, _password())
    assert await _load(email) is None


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


async def test_the_cli_creates_disables_and_deletes_with_a_hidden_prompt(email: str, capsys: pytest.CaptureFixture[str]) -> None:
    password = _password()
    prompt, asked = _prompting(password, password)

    assert await cli.run(["create-review-user", "--email", email], prompt) == 0
    assert len(asked) == 2
    assert await cli.run(["disable-review-user", "--email", email]) == 0
    assert (await _load(email)).is_active is False  # type: ignore[union-attr]
    assert await cli.run(["delete-review-user", "--email", email]) == 0
    assert await _load(email) is None
    assert password not in capsys.readouterr().out


async def test_the_cli_creates_nothing_when_the_two_entries_differ(email: str) -> None:
    prompt, _ = _prompting(_password(), _password())
    assert await cli.run(["create-review-user", "--email", email], prompt) == 1
    assert await _load(email) is None


async def test_the_cli_reports_a_refusal_without_a_traceback(email: str, capsys: pytest.CaptureFixture[str]) -> None:
    await _make_account(email, superuser=True)
    assert await cli.run(["delete-review-user", "--email", email]) == 1
    assert "superuser" in capsys.readouterr().out
    assert await _load(email) is not None


async def test_the_cli_has_no_password_argument() -> None:
    with pytest.raises(SystemExit):
        await cli.run(["create-review-user", "--email", "a@example.com", "--password", "x"])
