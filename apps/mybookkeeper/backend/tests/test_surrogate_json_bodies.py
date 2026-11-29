"""Endpoints whose validators quote the caller's text: a lone surrogate in it is a 422, not a 500.

``PATCH /reply-templates/{id}`` joins the caller's own keys into its ValueError
message; ``POST /classification-rules`` quotes an unconstrained ``category``.
pydantic-core can't build either message from a surrogate, so they raised a
``UnicodeEncodeError`` before any handler could run.
"""
from __future__ import annotations

import contextlib
import json
import uuid
from contextlib import asynccontextmanager
from typing import AsyncIterator
from unittest.mock import patch

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import current_active_user
from app.main import app
from app.models.organization.organization import Organization
from app.models.user.user import User
from app.repositories import organization_repo
from app.repositories.inquiries import reply_template_repo

LONE_SURROGATE = chr(0xD800)
REPLACEMENT = chr(0xFFFD)
JSON_HEADERS = {"content-type": "application/json"}


@pytest_asyncio.fixture()
async def user(db: AsyncSession) -> User:
    row = User(
        id=uuid.uuid4(),
        email=f"surrogate-{uuid.uuid4().hex[:8]}@example.com",
        hashed_password="fakehash",
        is_active=True,
        is_superuser=False,
        is_verified=True,
    )
    db.add(row)
    await db.commit()
    return row


@pytest_asyncio.fixture()
async def org(db: AsyncSession, user: User) -> Organization:
    created = await organization_repo.create(db, f"Org {uuid.uuid4().hex[:6]}", user.id)
    await db.commit()
    return created


@pytest.fixture(autouse=True)
def _on_test_session(db: AsyncSession):
    @asynccontextmanager
    async def _session():
        yield db

    with (
        patch("app.core.permissions.AsyncSessionLocal", _session),
        patch("app.services.inquiries.reply_template_service.AsyncSessionLocal", _session),
        patch("app.services.inquiries.reply_template_service.unit_of_work", _session),
    ):
        yield


@contextlib.asynccontextmanager
async def _client_as(user: User) -> AsyncIterator[AsyncClient]:
    app.dependency_overrides[current_active_user] = lambda: user
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            yield client
    finally:
        app.dependency_overrides.clear()


async def test_a_surrogate_in_a_reply_template_key_is_a_422(db: AsyncSession, user: User, org: Organization) -> None:
    template = await reply_template_repo.create(
        db, organization_id=org.id, user_id=user.id, name="Reply", subject_template="s", body_template="b",
    )
    await db.commit()

    async with _client_as(user) as client:
        # json.dumps writes the surrogate as an escape; httpx would refuse to encode the character itself.
        response = await client.patch(
            f"/reply-templates/{template.id}",
            content=json.dumps({f"x{LONE_SURROGATE}": None}),
            headers={**JSON_HEADERS, "X-Organization-Id": str(org.id)},
        )

    assert response.status_code == 422, response.text
    assert f"x{REPLACEMENT}" in response.json()["detail"][0]["msg"]


async def test_a_surrogate_in_a_classification_rule_category_is_a_422(user: User, org: Organization) -> None:
    body = {"match_type": "vendor", "match_pattern": "Acme", "category": f"repairs{LONE_SURROGATE}"}

    async with _client_as(user) as client:
        response = await client.post(
            "/classification-rules",
            content=json.dumps(body),
            headers={**JSON_HEADERS, "X-Organization-Id": str(org.id)},
        )

    assert response.status_code == 422, response.text
    assert f"repairs{REPLACEMENT}" in response.json()["detail"][0]["msg"]
