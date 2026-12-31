"""A visit saved while its place is being merged is never lost: two real sessions, real row locks."""
from __future__ import annotations

import asyncio
import uuid
from collections.abc import Callable, Coroutine
from typing import Any

import pytest
from food_log_support import SignedIn, make_place, visit_body
from httpx import AsyncClient
from sqlalchemy import text

from app.db.session import unit_of_work
from app.repositories.food_log import visit_repository
from app.schemas.food_log.visit_create_request import VisitCreateRequest
from app.services.food_log import place_service, visit_service

_WAIT_SECONDS = 10


async def _until_a_backend_waits_on_a_lock() -> None:
    """Return once some database session is blocked on a row lock (polled; fails after a bound)."""
    async def blocked() -> bool:
        async with unit_of_work() as db:
            count = (await db.execute(text(
                "SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'",
            ))).scalar_one()
        return count > 0

    async def poll() -> None:
        while not await blocked():
            await asyncio.sleep(0.02)

    await asyncio.wait_for(poll(), _WAIT_SECONDS)


def _pause_once(monkeypatch: pytest.MonkeyPatch, name: str) -> tuple[asyncio.Event, asyncio.Event]:
    """Make ``visit_repository.<name>`` announce it was reached and wait to be released, then do its work."""
    reached, release = asyncio.Event(), asyncio.Event()
    real: Callable[..., Coroutine[Any, Any, Any]] = getattr(visit_repository, name)

    async def paused(*args: Any, **kwargs: Any) -> Any:
        reached.set()
        await asyncio.wait_for(release.wait(), _WAIT_SECONDS)
        return await real(*args, **kwargs)

    monkeypatch.setattr(visit_repository, name, paused)
    return reached, release


async def _visits_of(http: AsyncClient, who: SignedIn, place_id: object) -> list[dict]:
    response = await http.get("/visits", params={"place_id": str(place_id)}, headers=who.headers)
    assert response.status_code == 200, response.text
    return response.json()["items"]


async def test_a_visit_being_saved_when_the_merge_starts_ends_on_the_survivor(
    http: AsyncClient, owner: SignedIn, monkeypatch: pytest.MonkeyPatch,
) -> None:
    source, target = await make_place(http, owner, name="Old"), await make_place(http, owner, name="New")
    request = VisitCreateRequest(**visit_body(source["id"]))
    reached, release = _pause_once(monkeypatch, "insert_idempotent")

    saving = asyncio.create_task(visit_service.create(owner.user.id, request))
    await asyncio.wait_for(reached.wait(), _WAIT_SECONDS)
    merging = asyncio.create_task(place_service.merge(owner.user.id, uuid.UUID(source["id"]), uuid.UUID(target["id"])))
    await _until_a_backend_waits_on_a_lock()
    release.set()
    saved, created = await asyncio.wait_for(saving, _WAIT_SECONDS)
    await asyncio.wait_for(merging, _WAIT_SECONDS)

    assert created is True
    assert [row["id"] for row in await _visits_of(http, owner, target["id"])] == [str(saved.id)]
    assert (await http.get(f"/visits/{saved.id}", headers=owner.headers)).json()["place_id"] == target["id"]


async def test_a_visit_arriving_while_the_merge_deletes_the_place_is_redirected_to_the_survivor(
    http: AsyncClient, owner: SignedIn, monkeypatch: pytest.MonkeyPatch,
) -> None:
    source, target = await make_place(http, owner, name="Old"), await make_place(http, owner, name="New")
    request = VisitCreateRequest(**visit_body(source["id"]))
    reached, release = _pause_once(monkeypatch, "move_to_place")

    merging = asyncio.create_task(place_service.merge(owner.user.id, uuid.UUID(source["id"]), uuid.UUID(target["id"])))
    await asyncio.wait_for(reached.wait(), _WAIT_SECONDS)
    saving = asyncio.create_task(visit_service.create(owner.user.id, request))
    await _until_a_backend_waits_on_a_lock()
    release.set()
    await asyncio.wait_for(merging, _WAIT_SECONDS)
    saved, created = await asyncio.wait_for(saving, _WAIT_SECONDS)

    assert created is True
    assert saved.place_id == uuid.UUID(target["id"])
    assert [row["id"] for row in await _visits_of(http, owner, target["id"])] == [str(saved.id)]


async def test_two_merges_of_the_same_pair_in_opposite_directions_do_not_deadlock(http: AsyncClient, owner: SignedIn) -> None:
    first, second = await make_place(http, owner, name="A"), await make_place(http, owner, name="B")
    ids = uuid.UUID(first["id"]), uuid.UUID(second["id"])

    results = await asyncio.wait_for(
        asyncio.gather(
            place_service.merge(owner.user.id, ids[0], ids[1]),
            place_service.merge(owner.user.id, ids[1], ids[0]),
            return_exceptions=True,
        ),
        _WAIT_SECONDS,
    )

    # One merge wins; the other finds its place gone. Neither hangs or fails with a database error.
    assert sum(1 for result in results if not isinstance(result, Exception)) == 1
    assert all(type(result).__name__ == "PlaceNotFoundError" for result in results if isinstance(result, Exception))
