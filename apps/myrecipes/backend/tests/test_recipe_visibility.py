"""A recipe is private until its owner shares it: every read path checks that.

Viewers: anonymous, another signed-in user, the owner. A private recipe answers a
non-owner exactly like a missing one (404, or an absent list row), so its existence
never leaks. Cook logs are owner-only whatever the visibility.
"""
from __future__ import annotations

import uuid
from typing import Any

import pytest
from httpx import AsyncClient


def _payload(title: str, **overrides: Any) -> dict:
    return {
        "title": title,
        "ingredients": [{"name": "flour", "quantity": 2, "unit": "cup"}],
        "steps": [{"instruction": "Mix."}],
        **overrides,
    }


async def _create(as_user, owner: dict, **overrides: Any) -> dict:
    title = f"Vis {uuid.uuid4().hex[:8]}"
    async with await as_user(owner) as authed:
        resp = await authed.post("/recipes", json=_payload(title, **overrides))
        assert resp.status_code == 201, resp.text
        tweak = await authed.post(
            f"/recipes/{resp.json()['id']}/versions",
            json={"change_note": "more", "ingredients": [{"name": "flour", "quantity": 3}], "steps": [{"instruction": "Mix well."}]},
        )
        assert tweak.status_code == 201, tweak.text
        return {**resp.json(), "v2": tweak.json()["id"]}


def _read_urls(recipe: dict) -> list[str]:
    rid, v1, v2 = recipe["id"], recipe["latest_version"]["id"], recipe["v2"]
    return [
        f"/recipes/{rid}",
        f"/recipes/{rid}/versions",
        f"/recipes/{rid}/versions/{v1}",
        f"/recipes/{rid}/versions/{v2}",
        f"/recipes/{rid}/versions/{v2}/diff",
        f"/recipes/{rid}/versions/{v2}/diff?against={v1}",
    ]


class TestDefaults:
    @pytest.mark.asyncio
    async def test_a_new_recipe_is_private(self, user_factory, as_user) -> None:
        recipe = await _create(as_user, await user_factory())
        assert recipe["visibility"] == "private"

    @pytest.mark.asyncio
    async def test_a_recipe_can_be_created_public(self, user_factory, as_user) -> None:
        recipe = await _create(as_user, await user_factory(), visibility="public")
        assert recipe["visibility"] == "public"

    @pytest.mark.asyncio
    async def test_a_value_other_than_private_or_public_is_422(self, user_factory, as_user) -> None:
        async with await as_user(await user_factory()) as authed:
            resp = await authed.post("/recipes", json=_payload("Bad", visibility="friends"))
        assert resp.status_code == 422


class TestPrivateRecipe:
    @pytest.mark.asyncio
    async def test_anonymous_gets_404_on_every_read(self, user_factory, as_user, client: AsyncClient) -> None:
        recipe = await _create(as_user, await user_factory())
        for url in _read_urls(recipe):
            assert (await client.get(url)).status_code == 404, url

    @pytest.mark.asyncio
    async def test_another_user_gets_404_on_every_read_and_cooks(self, user_factory, as_user) -> None:
        recipe = await _create(as_user, await user_factory())
        rid, v1 = recipe["id"], recipe["latest_version"]["id"]
        async with await as_user(await user_factory()) as other:
            for url in [*_read_urls(recipe), f"/recipes/{rid}/cooks", f"/recipes/{rid}/versions/{v1}/cooks"]:
                assert (await other.get(url)).status_code == 404, url

    @pytest.mark.asyncio
    async def test_the_owner_reads_it_everywhere(self, user_factory, as_user) -> None:
        recipe = await _create(as_user, owner := await user_factory())
        async with await as_user(owner) as authed:
            for url in _read_urls(recipe):
                assert (await authed.get(url)).status_code == 200, url
            assert (await authed.get(f"/recipes/{recipe['id']}")).json()["visibility"] == "private"
            assert (await authed.get(f"/recipes/{recipe['id']}/cooks")).status_code == 200

    @pytest.mark.asyncio
    async def test_it_is_absent_from_every_list_but_the_owners_own(
        self, user_factory, as_user, client: AsyncClient,
    ) -> None:
        recipe = await _create(as_user, owner := await user_factory())
        title = recipe["title"]

        anon = (await client.get("/recipes", params={"search": title})).json()
        assert (anon["total"], anon["items"]) == (0, [])
        async with await as_user(await user_factory()) as other:
            theirs = (await other.get("/recipes", params={"search": title})).json()
            assert (theirs["total"], theirs["items"]) == (0, [])
            assert (await other.get("/recipes", params={"search": title, "owner": "me"})).json()["total"] == 0
        async with await as_user(owner) as authed:
            mine = (await authed.get("/recipes", params={"owner": "me", "search": title})).json()
            assert [r["id"] for r in mine["items"]] == [recipe["id"]]
            assert mine["items"][0]["visibility"] == "private"
            # The default list is "what I may read": the owner's own private recipe is in it.
            everyone = (await authed.get("/recipes", params={"search": title})).json()
            assert [r["id"] for r in everyone["items"]] == [recipe["id"]]

    @pytest.mark.asyncio
    async def test_the_default_list_is_public_plus_the_viewers_own_private(
        self, user_factory, as_user, client: AsyncClient,
    ) -> None:
        me, them = await user_factory(), await user_factory()
        mine_private = await _create(as_user, me)
        mine_public = await _create(as_user, me, visibility="public")
        their_private = await _create(as_user, them)
        their_public = await _create(as_user, them, visibility="public")
        ids = {mine_private["id"], mine_public["id"], their_private["id"], their_public["id"]}

        async with await as_user(me) as authed:
            default = (await authed.get("/recipes", params={"limit": 100})).json()
            owner_me = (await authed.get("/recipes", params={"limit": 100, "owner": "me"})).json()
        assert {r["id"] for r in default["items"]} & ids == {
            mine_private["id"], mine_public["id"], their_public["id"],
        }
        assert {r["id"] for r in owner_me["items"]} & ids == {mine_private["id"], mine_public["id"]}
        assert default["total"] == len(default["items"])

        anon = (await client.get("/recipes", params={"limit": 100})).json()
        assert {r["id"] for r in anon["items"]} & ids == {mine_public["id"], their_public["id"]}

    @pytest.mark.asyncio
    async def test_a_non_owner_cannot_change_it(self, user_factory, as_user) -> None:
        recipe = await _create(as_user, await user_factory())
        async with await as_user(await user_factory()) as other:
            resp = await other.patch(f"/recipes/{recipe['id']}", json={"visibility": "public"})
        assert resp.status_code == 404


class TestPublicRecipe:
    @pytest.mark.asyncio
    async def test_anyone_reads_it_and_it_is_listed_publicly(
        self, user_factory, as_user, client: AsyncClient,
    ) -> None:
        recipe = await _create(as_user, await user_factory(), visibility="public")
        for url in _read_urls(recipe):
            assert (await client.get(url)).status_code == 200, url
        listed = (await client.get("/recipes", params={"search": recipe["title"]})).json()
        assert [r["id"] for r in listed["items"]] == [recipe["id"]]
        assert listed["items"][0]["visibility"] == "public"
        async with await as_user(await user_factory()) as other:
            assert (await other.get(f"/recipes/{recipe['id']}")).status_code == 200

    @pytest.mark.asyncio
    async def test_its_cook_logs_stay_owner_only(self, user_factory, as_user) -> None:
        recipe = await _create(as_user, await user_factory(), visibility="public")
        async with await as_user(await user_factory()) as other:
            assert (await other.get(f"/recipes/{recipe['id']}/cooks")).status_code == 404


class TestChangingVisibility:
    @pytest.mark.asyncio
    async def test_the_owner_shares_then_unshares(self, user_factory, as_user, client: AsyncClient) -> None:
        recipe = await _create(as_user, owner := await user_factory())
        url = f"/recipes/{recipe['id']}"
        async with await as_user(owner) as authed:
            shared = await authed.patch(url, json={"visibility": "public"})
            assert shared.status_code == 200 and shared.json()["visibility"] == "public"
            assert (await client.get(url)).status_code == 200

            hidden = await authed.patch(url, json={"visibility": "private"})
            assert hidden.status_code == 200 and hidden.json()["visibility"] == "private"
            assert (await client.get(url)).status_code == 404

    @pytest.mark.asyncio
    async def test_an_update_that_omits_visibility_leaves_it(self, user_factory, as_user) -> None:
        recipe = await _create(as_user, owner := await user_factory(), visibility="public")
        async with await as_user(owner) as authed:
            resp = await authed.patch(f"/recipes/{recipe['id']}", json={"title": "Renamed"})
        assert resp.json()["visibility"] == "public"

    @pytest.mark.asyncio
    async def test_a_null_or_unknown_visibility_is_422(self, user_factory, as_user) -> None:
        recipe = await _create(as_user, owner := await user_factory())
        async with await as_user(owner) as authed:
            assert (await authed.patch(f"/recipes/{recipe['id']}", json={"visibility": None})).status_code == 422
            assert (await authed.patch(f"/recipes/{recipe['id']}", json={"visibility": "friends"})).status_code == 422
