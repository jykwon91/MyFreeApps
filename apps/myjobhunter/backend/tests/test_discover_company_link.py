"""``POST /discover/jobs/{job_id}/company``: the company behind a discovered posting."""
from __future__ import annotations

import uuid

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.company.company import Company
from app.models.discovery.discovered_job import DiscoveredJob


async def _job(db: AsyncSession, user_id: str, company_name: str, external_id: str = "one") -> DiscoveredJob:
    job = DiscoveredJob(
        user_id=uuid.UUID(user_id),
        source="jsearch",
        source_external_id=external_id,
        title="Platform Engineer",
        company_name=company_name,
        remote_type="remote",
    )
    db.add(job)
    await db.commit()
    return job


async def _companies(db: AsyncSession) -> list[Company]:
    return list((await db.execute(select(Company))).scalars())


@pytest.mark.asyncio
async def test_creates_the_company_once_and_links_the_posting(
    db: AsyncSession, user_factory, as_user,
):
    user = await user_factory()
    job = await _job(db, user["id"], "  Acme Labs ")

    async with await as_user(user) as client:
        first = await client.post(f"/discover/jobs/{job.id}/company")
        again = await client.post(f"/discover/jobs/{job.id}/company")

    assert first.status_code == 200, first.text
    assert first.json()["name"] == "Acme Labs"
    assert again.json()["id"] == first.json()["id"]
    assert [str(c.id) for c in await _companies(db)] == [first.json()["id"]]
    await db.refresh(job)
    assert str(job.company_id) == first.json()["id"]


@pytest.mark.asyncio
async def test_reuses_the_callers_company_with_that_name(
    db: AsyncSession, user_factory, as_user,
):
    user = await user_factory()
    existing = Company(user_id=uuid.UUID(user["id"]), name="Acme")
    db.add(existing)
    await db.commit()
    job = await _job(db, user["id"], "ACME")

    async with await as_user(user) as client:
        response = await client.post(f"/discover/jobs/{job.id}/company")

    assert response.json()["id"] == str(existing.id)
    assert len(await _companies(db)) == 1


@pytest.mark.asyncio
async def test_never_links_to_another_users_company(
    db: AsyncSession, user_factory, as_user,
):
    owner = await user_factory()
    other = await user_factory()
    theirs = Company(user_id=uuid.UUID(other["id"]), name="Acme")
    db.add(theirs)
    await db.commit()
    job = await _job(db, owner["id"], "Acme")

    async with await as_user(owner) as client:
        response = await client.post(f"/discover/jobs/{job.id}/company")

    assert response.json()["id"] != str(theirs.id)
    assert response.json()["user_id"] == owner["id"]


@pytest.mark.asyncio
async def test_another_users_posting_is_not_found(
    db: AsyncSession, user_factory, as_user,
):
    owner = await user_factory()
    intruder = await user_factory()
    job = await _job(db, owner["id"], "Acme")

    async with await as_user(intruder) as client:
        response = await client.post(f"/discover/jobs/{job.id}/company")

    assert response.status_code == 404
    assert await _companies(db) == []
    await db.refresh(job)
    assert job.company_id is None


@pytest.mark.asyncio
async def test_requires_a_signed_in_user(client):
    response = await client.post(f"/discover/jobs/{uuid.uuid4()}/company")

    assert response.status_code == 401
