"""The boot seed creates the operator once per deployment; deleting the account in the app is permanent.

Real app, real Postgres. ``unit_of_work`` commits, so each test removes the operator it made and the
deployment's seed marker around itself.
"""
from __future__ import annotations

import asyncio
import uuid
from collections.abc import AsyncIterator, Iterator

import pytest
import pytest_asyncio
from fastapi_users.password import PasswordHelper
from httpx import ASGITransport, AsyncClient
from platform_shared.core.audit import (
    register_sensitive_fields,
    register_skip_fields,
    register_skip_tables,
    reset_registry,
)
from platform_shared.core.operator_seed_outcome import OperatorSeedOutcome
from platform_shared.db.advisory_lock import lock_int
from platform_shared.db.models.operator_seed import OperatorSeed
from platform_shared.repositories import operator_seed_repo
from sqlalchemy import delete, func, select, text

from app.cli.seed_operator import run_seed_operator_command
from app.core.audit import MGA_SENSITIVE_FIELDS, MGA_SKIP_FIELDS, MGA_SKIP_TABLES
from app.core.config import settings
from app.db.session import unit_of_work
from app.main import app
from app.models.user.user import User
from app.repositories.user import user_repo
from app.services.user import seed_user_service

_PASSWORD = "operator-password-12345"


@pytest.fixture()
def email() -> str:
    return f"owner-{uuid.uuid4().hex[:12]}@example.com"


@pytest.fixture(autouse=True)
def _detach_audit_listener() -> Iterator[None]:
    """The lifespan attaches the audit listener from MGA's import-time registry, which
    ``reset_registry`` also clears, so it is filled again for the tests that follow."""
    yield
    reset_registry()
    register_sensitive_fields(MGA_SENSITIVE_FIELDS)
    register_skip_tables(MGA_SKIP_TABLES)
    register_skip_fields(MGA_SKIP_FIELDS)


@pytest.fixture(autouse=True)
def _configured_seed(monkeypatch: pytest.MonkeyPatch, email: str) -> None:
    monkeypatch.setattr(settings, "seed_user_email", email)
    monkeypatch.setattr(settings, "seed_user_password_hash", PasswordHelper().hash(_PASSWORD))
    monkeypatch.setattr(settings, "minio_skip_startup_check", True)


@pytest_asyncio.fixture(autouse=True)
async def _clean(email: str) -> AsyncIterator[None]:
    await _forget_seed()
    yield
    async with unit_of_work() as db:
        user = await user_repo.get_by_email(db, email)
        if user is not None:
            await db.execute(text("DELETE FROM auth_events WHERE user_id = :uid"), {"uid": user.id})
            await db.execute(delete(User).where(User.id == user.id))
    await _forget_seed()


@pytest_asyncio.fixture()
async def http() -> AsyncIterator[AsyncClient]:
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        yield client


async def _forget_seed() -> None:
    async with unit_of_work() as db:
        await db.execute(delete(OperatorSeed))


async def _user(email: str) -> User | None:
    async with unit_of_work() as db:
        return await user_repo.get_by_email(db, email)


async def _seeded() -> bool:
    async with unit_of_work() as db:
        return await operator_seed_repo.is_seeded(db)


async def _boot() -> None:
    """Run the app's real lifespan to its end, which runs the startup seed."""
    async with app.router.lifespan_context(app):
        pass


async def _delete_in_app(http: AsyncClient, email: str) -> None:
    login = await http.post("/auth/jwt/login", data={"username": email, "password": _PASSWORD})
    assert login.status_code == 200, login.text
    response = await http.request(
        "DELETE",
        "/users/me",
        json={"password": _PASSWORD, "confirm_email": email},
        headers={"Authorization": f"Bearer {login.json()['access_token']}"},
    )
    assert response.status_code == 204, response.text


async def test_the_first_boot_creates_the_operator_and_records_the_seed(email: str) -> None:
    await _boot()

    user = await _user(email)
    assert user is not None and user.is_superuser
    assert await _seeded()


async def test_a_boot_after_the_owner_deleted_the_account_does_not_recreate_it(http: AsyncClient, email: str) -> None:
    await _boot()
    await _delete_in_app(http, email)
    assert await _user(email) is None

    await _boot()

    assert await _user(email) is None
    sign_in = await http.post("/auth/jwt/login", data={"username": email, "password": _PASSWORD})
    assert sign_in.status_code == 400


async def test_nobody_can_register_into_the_vacated_address(http: AsyncClient, email: str) -> None:
    await _boot()
    await _delete_in_app(http, email)

    for path in ("/auth/register", "/auth/mobile/register"):
        response = await http.post(path, json={"email": email, "password": "another-password-12345"})
        assert response.status_code in (404, 405), (path, response.status_code)
    assert await _user(email) is None


async def test_a_deployment_that_already_has_its_operator_only_records_the_seed(email: str) -> None:
    existing = User(
        id=uuid.uuid4(), email=email, hashed_password="kept", is_active=True, is_verified=True, is_superuser=True,
    )
    async with unit_of_work() as db:
        db.add(existing)

    outcome = await seed_user_service.seed_operator_user(email, "ignored")

    assert outcome == OperatorSeedOutcome.ADOPTED_EXISTING
    assert await _seeded()
    kept = await _user(email)
    assert kept is not None and kept.id == existing.id and kept.hashed_password == "kept"


async def test_a_seeded_deployment_creates_nothing(email: str) -> None:
    async with unit_of_work() as db:
        await operator_seed_repo.mark_seeded(db)

    assert await seed_user_service.seed_operator_user(email, "hash") == OperatorSeedOutcome.ALREADY_SEEDED
    assert await _user(email) is None


async def test_the_marker_keeps_one_row_however_often_it_is_recorded() -> None:
    for _ in range(3):
        async with unit_of_work() as db:
            await operator_seed_repo.mark_seeded(db)

    async with unit_of_work() as db:
        assert (await db.execute(select(func.count()).select_from(OperatorSeed))).scalar_one() == 1


async def test_seed_operator_brings_the_account_back_on_the_operators_say_so(http: AsyncClient, email: str) -> None:
    await _boot()
    await _delete_in_app(http, email)

    assert await run_seed_operator_command() == 0

    user = await _user(email)
    assert user is not None and user.is_superuser
    assert (await http.post("/auth/jwt/login", data={"username": email, "password": _PASSWORD})).status_code == 200
    await _boot()  # a later boot leaves it alone
    assert await _user(email) is not None


async def test_seed_operator_refuses_when_the_account_exists(email: str, capsys: pytest.CaptureFixture[str]) -> None:
    await _boot()

    assert await run_seed_operator_command() == 1
    assert "already exists" in capsys.readouterr().out


@pytest.mark.parametrize("unset", ["seed_user_email", "seed_user_password_hash"])
async def test_seed_operator_needs_both_seed_settings(
    unset: str, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str], email: str,
) -> None:
    monkeypatch.setattr(settings, unset, "")

    assert await run_seed_operator_command() == 1
    assert "must both be set" in capsys.readouterr().out
    assert await _user(email) is None


async def test_workers_seeding_at_once_create_one_operator_and_one_marker(email: str) -> None:
    outcomes = await asyncio.gather(*(seed_user_service.seed_operator_user(email, "hash") for _ in range(3)))

    assert sorted(outcomes) == sorted([OperatorSeedOutcome.CREATED, OperatorSeedOutcome.ALREADY_SEEDED, OperatorSeedOutcome.ALREADY_SEEDED])
    async with unit_of_work() as db:
        assert (await db.execute(select(func.count()).select_from(User).where(User.email == email))).scalar_one() == 1
        assert (await db.execute(select(func.count()).select_from(OperatorSeed))).scalar_one() == 1


async def test_workers_seeding_at_once_beside_an_existing_operator_record_one_marker(email: str) -> None:
    async with unit_of_work() as db:
        db.add(User(id=uuid.uuid4(), email=email, hashed_password="kept", is_active=True, is_verified=True, is_superuser=True))

    outcomes = await asyncio.gather(*(seed_user_service.seed_operator_user(email, "hash") for _ in range(3)))

    assert sorted(outcomes) == sorted([OperatorSeedOutcome.ADOPTED_EXISTING, OperatorSeedOutcome.ALREADY_SEEDED, OperatorSeedOutcome.ALREADY_SEEDED])
    async with unit_of_work() as db:
        assert (await db.execute(select(func.count()).select_from(OperatorSeed))).scalar_one() == 1


def test_the_seed_lock_keeps_the_namespace_already_deployed() -> None:
    # A deployed contract: old and new workers booting side by side must wait on the same lock.
    assert seed_user_service._SEED_LOCK_NAMESPACE == lock_int(b"mga.operator_seed")
