"""The data export decides, for every table the user owns, whether its rows are carried or why they are not."""
import uuid
from datetime import datetime, timezone
from types import SimpleNamespace

from httpx import AsyncClient
from sqlalchemy import Column, ForeignKey, MetaData, Table, Uuid
from sqlalchemy.ext.asyncio import AsyncSession

import app.models
from app.core.export_coverage import EXPORTED_TABLES, NOT_EXPORTED_TABLES
from app.db.base import Base
from app.models.user.user import User
from app.services.user import account_service
from platform_shared.testing.factories import hash_test_password
from platform_shared.testing.model_loading import load_all_models

load_all_models(app.models)

_USER_TABLE = User.__table__.name


def _user_owned_tables(metadata: MetaData = Base.metadata) -> set[str]:
    """Tables that reference the user directly or through any chain of foreign keys (visit -> dish -> photo)."""
    owned = {_USER_TABLE}
    grew = True
    while grew:
        reachable = {
            table.name
            for table in metadata.tables.values()
            if table.name not in owned and any(fk.column.table.name in owned for fk in table.foreign_keys)
        }
        grew = bool(reachable)
        owned |= reachable
    return owned - {_USER_TABLE}


def test_every_user_owned_table_is_exported_or_explained() -> None:
    decided = set(EXPORTED_TABLES) | set(NOT_EXPORTED_TABLES)
    undecided = _user_owned_tables() - decided
    assert not undecided, (
        f"These tables reference {_USER_TABLE} but the data export neither carries nor excuses them: {sorted(undecided)}. "
        "Add each to EXPORTED_TABLES (and to account_service.build_export) or to NOT_EXPORTED_TABLES with a reason, "
        "in app/core/export_coverage.py."
    )


def test_no_table_is_decided_twice_or_after_it_is_gone() -> None:
    assert not set(EXPORTED_TABLES) & set(NOT_EXPORTED_TABLES)
    assert set(EXPORTED_TABLES) | set(NOT_EXPORTED_TABLES) <= _user_owned_tables()


def test_a_table_only_reachable_through_a_child_of_the_user_is_still_found() -> None:
    metadata = MetaData()
    Table(_USER_TABLE, metadata, Column("id", Uuid, primary_key=True))
    Table("visit", metadata, Column("id", Uuid, primary_key=True), Column("user_id", ForeignKey(f"{_USER_TABLE}.id")))
    Table("dish", metadata, Column("id", Uuid, primary_key=True), Column("visit_id", ForeignKey("visit.id")))
    Table("dish_photo", metadata, Column("id", Uuid, primary_key=True), Column("dish_id", ForeignKey("dish.id")))
    Table("cuisine", metadata, Column("id", Uuid, primary_key=True))

    assert _user_owned_tables(metadata) == {"visit", "dish", "dish_photo"}


def test_every_exclusion_has_a_reason() -> None:
    assert all(reason.strip() for reason in NOT_EXPORTED_TABLES.values())


async def test_the_export_carries_a_key_for_every_exported_table() -> None:
    user = SimpleNamespace(id="u1", email="a@example.com", display_name="A", is_verified=True, totp_enabled=False)
    payload = await account_service.build_export(None, user)  # type: ignore[arg-type]
    assert set(EXPORTED_TABLES.values()) <= set(payload)
    assert payload["user"] == {"id": "u1", "email": "a@example.com", "display_name": "A", "is_verified": True, "totp_enabled": False}
    exported_at = datetime.fromisoformat(str(payload["exported_at"]))
    assert exported_at.tzinfo == timezone.utc


async def test_the_export_route_returns_the_signed_in_users_profile_as_a_download(client: AsyncClient, db: AsyncSession) -> None:
    password = "operator-password-12345"
    user = User(
        id=uuid.uuid4(),
        email=f"export-{uuid.uuid4().hex[:12]}@example.com",
        hashed_password=hash_test_password(password),
        is_active=True,
        is_verified=True,
        is_superuser=False,
    )
    db.add(user)
    await db.flush()
    login = await client.post("/auth/jwt/login", data={"username": user.email, "password": password})
    assert login.status_code == 200, login.text

    response = await client.get("/users/me/export", headers={"Authorization": f"Bearer {login.json()['access_token']}"})

    assert response.status_code == 200
    assert response.headers["content-disposition"].startswith("attachment; filename=myfoodlog-export-")
    body = response.json()
    assert body["user"]["email"] == user.email
    assert "hashed_password" not in body["user"]
