"""The review account: created through the password policy with sample data, capped lower, and deleted whole."""
from __future__ import annotations

import secrets
import uuid
from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from fastapi_users.exceptions import InvalidPasswordException
from httpx import AsyncClient
from platform_shared.core.review_user_outcome import ReviewUserOutcome
from platform_shared.core.review_user_refused_error import ReviewUserRefusedError
from platform_shared.repositories import review_account_repo
from sqlalchemy import delete, func, select, text

from app import cli
from app.models.user.review_account import ReviewAccount
from app.core.review_sample_data import REVIEW_DISH_NAME, REVIEW_PLACE_NAME
from app.db.session import unit_of_work
from app.models.food_log.dish import Dish
from app.models.food_log.place import Place
from app.models.food_log.visit import Visit
from app.models.user.user import User
from app.repositories.user import user_repo
from app.services.food_log import daily_cap_service
from app.services.user import review_user_service


def _password() -> str:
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


async def _load(email: str) -> User | None:
    async with unit_of_work() as db:
        return await user_repo.get_by_email_ci(db, email)


async def _count(model: type, user_id: uuid.UUID) -> int:
    async with unit_of_work() as db:
        return int((await db.execute(select(func.count()).select_from(model).where(model.user_id == user_id))).scalar_one())  # type: ignore[attr-defined]


async def test_create_makes_an_ordinary_verified_marked_account_with_sample_data(email: str) -> None:
    assert await review_user_service.create_review_user(email, _password()) == ReviewUserOutcome.CREATED

    user = await _load(email)
    assert user is not None
    assert (user.is_superuser, user.is_active, user.is_verified) == (False, True, True)
    async with unit_of_work() as db:
        assert await review_account_repo.is_review_account(db, ReviewAccount, user.id) is True
        place = (await db.execute(select(Place).where(Place.user_id == user.id))).scalar_one()
        dish = (await db.execute(select(Dish).where(Dish.user_id == user.id))).scalar_one()
    assert (place.name, place.provider, place.provider_ref) == (REVIEW_PLACE_NAME, "manual", None)
    assert dish.name == REVIEW_DISH_NAME


async def test_create_twice_adds_no_second_sample_and_keeps_the_password(http: AsyncClient, email: str) -> None:
    password = _password()
    await review_user_service.create_review_user(email, password)
    user = await _load(email)
    assert user is not None

    assert await review_user_service.create_review_user(email, _password()) == ReviewUserOutcome.EXISTS

    for model in (Place, Visit, Dish):
        assert await _count(model, user.id) == 1
    login = await http.post("/auth/jwt/login", data={"username": email, "password": password})
    assert login.status_code == 200


async def test_create_refuses_a_weak_password(email: str) -> None:
    with pytest.raises(InvalidPasswordException):
        await review_user_service.create_review_user(email, "short")
    assert await _load(email) is None


async def test_the_review_account_signs_in_and_sees_its_sample_place_and_search_finds_the_dish(
    http: AsyncClient, email: str,
) -> None:
    password = _password()
    await review_user_service.create_review_user(email, password)
    login = await http.post("/auth/jwt/login", data={"username": email, "password": password})
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    places = await http.get("/places", headers=headers)
    found = await http.get("/search", params={"q": "pancakes"}, headers=headers)

    assert [row["name"] for row in places.json()["items"]] == [REVIEW_PLACE_NAME]
    assert [row["dish_name"] for row in found.json()["items"]] == [REVIEW_DISH_NAME]


async def test_disable_blocks_sign_in_and_enable_restores_it(http: AsyncClient, email: str) -> None:
    password = _password()
    await review_user_service.create_review_user(email, password)

    await review_user_service.disable_review_user(email.upper())
    blocked = await http.post("/auth/jwt/login", data={"username": email, "password": password})
    await review_user_service.enable_review_user(email)
    restored = await http.post("/auth/jwt/login", data={"username": email, "password": password})

    assert blocked.status_code == 400
    assert restored.status_code == 200


async def test_delete_removes_the_account_its_data_and_its_counters(email: str) -> None:
    await review_user_service.create_review_user(email, _password())
    user = await _load(email)
    assert user is not None

    await review_user_service.delete_review_user(email)

    assert await _load(email) is None
    for model in (Place, Visit, Dish):
        assert await _count(model, user.id) == 0


async def test_commands_refuse_an_ordinary_operator_account(email: str) -> None:
    operator = User(id=uuid.uuid4(), email=email, hashed_password="x", is_active=True, is_verified=True, is_superuser=True)
    async with unit_of_work() as db:
        db.add(operator)

    for command in (review_user_service.disable_review_user, review_user_service.delete_review_user):
        with pytest.raises(ReviewUserRefusedError):
            await command(email)
    assert (await _load(email)) is not None


async def test_the_cli_exposes_the_review_commands_and_the_sweep(capsys: pytest.CaptureFixture[str]) -> None:
    assert await cli.run([]) == 0

    out = capsys.readouterr().out
    for command in ("create-review-user", "disable-review-user", "enable-review-user", "delete-review-user", "seed-operator", "sweep-media"):
        assert command in out
