"""The repositories enforce who may read a recipe and its versions themselves.

A caller that forgets the service-level check still cannot read a private (someone else's)
or soft-deleted recipe's versions, or list it.
"""
from __future__ import annotations

import uuid
from typing import Any

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories.recipe import recipe_repository, recipe_version_repository


async def _create(as_user, owner: dict[str, Any], visibility: str) -> dict[str, Any]:
    async with await as_user(owner) as authed:
        resp = await authed.post(
            "/recipes",
            json={
                "title": f"Repo {uuid.uuid4().hex[:8]}",
                "visibility": visibility,
                "ingredients": [{"name": "flour", "quantity": 2, "unit": "cup"}],
                "steps": [{"instruction": "Mix."}],
            },
        )
    assert resp.status_code == 201, resp.text
    return resp.json()


def _ids(recipe: dict[str, Any]) -> tuple[uuid.UUID, uuid.UUID]:
    return uuid.UUID(recipe["id"]), uuid.UUID(recipe["latest_version"]["id"])


class TestVersionsOfARecipeTheViewerMayRead:
    @pytest.mark.asyncio
    async def test_a_public_recipes_versions_are_readable_by_anyone(
        self, user_factory, as_user, db: AsyncSession,
    ) -> None:
        recipe = await _create(as_user, await user_factory(), "public")
        recipe_id, version_id = _ids(recipe)
        stranger = uuid.uuid4()
        for viewer in (None, stranger):
            assert [v.id for v in await recipe_version_repository.list_readable_by_recipe(db, recipe_id, viewer)] == [version_id]
            found = await recipe_version_repository.get_readable_by_id(db, version_id, recipe_id, viewer)
            assert found is not None and found.id == version_id

    @pytest.mark.asyncio
    async def test_a_private_recipes_versions_are_readable_by_its_owner_only(
        self, user_factory, as_user, db: AsyncSession,
    ) -> None:
        owner = await user_factory()
        recipe_id, version_id = _ids(await _create(as_user, owner, "private"))
        owner_id = uuid.UUID(owner["id"])

        assert [v.id for v in await recipe_version_repository.list_readable_by_recipe(db, recipe_id, owner_id)] == [version_id]
        assert await recipe_version_repository.get_readable_by_id(db, version_id, recipe_id, owner_id) is not None
        for viewer in (None, uuid.uuid4()):
            assert await recipe_version_repository.list_readable_by_recipe(db, recipe_id, viewer) == []
            assert await recipe_version_repository.get_readable_by_id(db, version_id, recipe_id, viewer) is None

    @pytest.mark.asyncio
    async def test_a_version_asked_for_under_another_recipe_is_not_found(
        self, user_factory, as_user, db: AsyncSession,
    ) -> None:
        owner = await user_factory()
        _, version_id = _ids(await _create(as_user, owner, "public"))
        other_recipe_id, _ = _ids(await _create(as_user, owner, "public"))
        assert await recipe_version_repository.get_readable_by_id(db, version_id, other_recipe_id, None) is None

    @pytest.mark.asyncio
    async def test_a_soft_deleted_recipes_versions_are_not_readable_even_by_its_owner(
        self, user_factory, as_user, db: AsyncSession,
    ) -> None:
        owner = await user_factory()
        recipe = await _create(as_user, owner, "public")
        recipe_id, version_id = _ids(recipe)
        async with await as_user(owner) as authed:
            assert (await authed.delete(f"/recipes/{recipe_id}")).status_code == 204
        owner_id = uuid.UUID(owner["id"])
        assert await recipe_version_repository.list_readable_by_recipe(db, recipe_id, owner_id) == []
        assert await recipe_version_repository.get_readable_by_id(db, version_id, recipe_id, owner_id) is None


class TestRecipeListsTheViewerMayRead:
    @pytest.mark.asyncio
    async def test_the_list_and_its_count_are_public_plus_the_viewers_own(
        self, user_factory, as_user, db: AsyncSession,
    ) -> None:
        me, them = await user_factory(), await user_factory()
        mine_private = await _create(as_user, me, "private")
        their_public = await _create(as_user, them, "public")
        their_private = await _create(as_user, them, "private")
        viewer = uuid.UUID(me["id"])

        for who, expected in (
            (viewer, {mine_private["id"], their_public["id"]}),
            (None, {their_public["id"]}),
        ):
            rows = await recipe_repository.list_readable(db, who, limit=500)
            ours = {mine_private["id"], their_public["id"], their_private["id"]}
            assert {str(r.id) for r in rows} & ours == expected
            assert await recipe_repository.count_readable(db, who) == len(rows)
