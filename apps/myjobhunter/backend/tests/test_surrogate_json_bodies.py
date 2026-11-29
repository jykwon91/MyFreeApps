"""A JSON body with a lone surrogate never reaches Postgres (it refuses one, and the request ended in a 500)."""
from __future__ import annotations

import json
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.company.company import Company

LONE_SURROGATE = chr(0xD800)
REPLACEMENT = chr(0xFFFD)
JSON_HEADERS = {"content-type": "application/json"}


async def test_a_surrogate_in_an_unconstrained_text_field_is_stored_as_the_replacement(user_factory, as_user) -> None:
    user = await user_factory()
    # json.dumps writes the surrogate as an escape; httpx would refuse to encode the character itself.
    body = json.dumps({"summary": f"Built things{LONE_SURROGATE}"})

    async with await as_user(user) as authed:
        patched = await authed.patch("/profile", content=body, headers=JSON_HEADERS)
        fetched = await authed.get("/profile")

    assert patched.status_code == 200, patched.text
    assert fetched.json()["summary"] == f"Built things{REPLACEMENT}"


async def test_a_surrogate_in_a_jsonb_field_is_stored_as_the_replacement(db: AsyncSession, user_factory, as_user) -> None:
    user = await user_factory()
    company = Company(user_id=uuid.UUID(user["id"]), name="Corp", primary_domain=f"corp-{uuid.uuid4().hex[:6]}.example")
    db.add(company)
    await db.flush()
    body = json.dumps(
        {
            "company_id": str(company.id),
            "role_title": "Engineer",
            "jd_parsed": {f"skill{LONE_SURROGATE}": [f"python{LONE_SURROGATE}"]},
        }
    )

    async with await as_user(user) as authed:
        created = await authed.post("/applications", content=body, headers=JSON_HEADERS)

    assert created.status_code == 201, created.text
    assert created.json()["jd_parsed"] == {f"skill{REPLACEMENT}": [f"python{REPLACEMENT}"]}
