"""Recipe domain tests — recipes, version history (tweaks), diff, cook logs.

Mirrors the MyJobHunter company-writes test style: register a fresh user via
``user_factory``, act through an authed client from ``as_user``, assert
tenant isolation (cross-user access -> 404, no existence leak). Runs against a
real Postgres in CI; the user-delete cascade cleans up all recipe rows.
"""
from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient


_TWEAK_CONTENT = {"ingredients": [{"name": "flour"}], "steps": [{"instruction": "Mix."}]}


def _recipe_payload(**overrides) -> dict:
    payload = {
        "title": "Chocolate Chip Cookies",
        "description": "Weeknight cookies",
        "source": "grandma",
        "servings": "24",
        "prep_minutes": 15,
        "cook_minutes": 11,
        "ingredients": [
            {"name": "flour", "quantity": 2, "unit": "cup"},
            {"name": "salt", "quantity": 1, "unit": "tsp"},
        ],
        "steps": [
            {"instruction": "Cream butter and sugar."},
            {"instruction": "Mix in dry ingredients."},
        ],
    }
    payload.update(overrides)
    return payload


# ---------------------------------------------------------------------------
# Create + auth
# ---------------------------------------------------------------------------


class TestCreateRecipe:
    @pytest.mark.asyncio
    async def test_create_returns_201_with_v1(self, user_factory, as_user) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            resp = await authed.post("/recipes", json=_recipe_payload())

        assert resp.status_code == 201, resp.text
        body = resp.json()
        # Public-read safe: the owner's user_id is never on the wire; the
        # creator sees is_owner=true and their own display name instead.
        assert "user_id" not in body
        assert body["is_owner"] is True
        assert isinstance(body["owner_display_name"], str)
        assert body["title"] == "Chocolate Chip Cookies"
        assert body["version_count"] == 1
        assert body["latest_version_number"] == 1
        lv = body["latest_version"]
        assert lv["version_number"] == 1
        assert len(lv["ingredients"]) == 2
        assert len(lv["steps"]) == 2
        # Every ingredient is assigned a lineage_key for diffing.
        assert all(i["lineage_key"] for i in lv["ingredients"])

    @pytest.mark.asyncio
    async def test_create_unauthenticated_returns_401(self, client: AsyncClient) -> None:
        resp = await client.post("/recipes", json=_recipe_payload())
        assert resp.status_code == 401

    @pytest.mark.asyncio
    async def test_create_rejects_extra_user_id(self, user_factory, as_user) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            resp = await authed.post(
                "/recipes", json={**_recipe_payload(), "user_id": user["id"]},
            )
        assert resp.status_code == 422, resp.text


# ---------------------------------------------------------------------------
# Read + tenant isolation
# ---------------------------------------------------------------------------


class TestReadRecipes:
    @pytest.mark.asyncio
    async def test_owner_me_returns_caller_recipes(self, user_factory, as_user) -> None:
        # owner=me is the tenant-scoped "My recipes" view (deterministic count).
        user = await user_factory()
        title = f"Caller Recipe {uuid.uuid4().hex[:8]}"
        async with await as_user(user) as authed:
            await authed.post("/recipes", json=_recipe_payload(title=title))
            resp = await authed.get("/recipes", params={"owner": "me"})
        assert resp.status_code == 200
        body = resp.json()["items"]
        assert len(body) == 1
        assert body[0]["title"] == title
        assert body[0]["is_owner"] is True

    @pytest.mark.asyncio
    @pytest.mark.parametrize(
        ("search", "expected"),
        [
            ("_", {"Snake_Case Stew"}),
            ("%", {"50% Off Pie"}),
            ("50%", {"50% Off Pie"}),
        ],
    )
    async def test_title_search_matches_wildcards_literally(
        self, user_factory, as_user, search: str, expected: set[str],
    ) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            for title in ["Snake_Case Stew", "50% Off Pie", "500 Calorie Cake", "Plain Bread"]:
                await authed.post("/recipes", json=_recipe_payload(title=title))
            resp = await authed.get("/recipes", params={"owner": "me", "search": search})
        assert resp.status_code == 200, resp.text
        body = resp.json()
        assert {item["title"] for item in body["items"]} == expected
        assert body["total"] == len(expected)

    @pytest.mark.asyncio
    async def test_owner_me_does_not_leak_other_users(self, user_factory, as_user) -> None:
        owner = await user_factory()
        attacker = await user_factory()
        async with await as_user(owner) as authed:
            await authed.post("/recipes", json=_recipe_payload())
        async with await as_user(attacker) as authed:
            resp = await authed.get("/recipes", params={"owner": "me"})
        # owner=me is scoped to the caller — the attacker owns nothing.
        assert resp.json() == {"items": [], "total": 0, "has_more": False, "next_cursor": None}

    @pytest.mark.asyncio
    async def test_other_user_can_read_but_not_own(self, user_factory, as_user) -> None:
        # Public-read: a logged-in non-owner can fetch someone else's recipe,
        # but is_owner is false and rollups are private (null).
        owner = await user_factory()
        attacker = await user_factory()
        async with await as_user(owner) as authed:
            recipe_id = (
                await authed.post("/recipes", json=_recipe_payload(visibility="public"))
            ).json()["id"]
        async with await as_user(attacker) as authed:
            resp = await authed.get(f"/recipes/{recipe_id}")
        assert resp.status_code == 200
        body = resp.json()
        assert body["is_owner"] is False
        assert "user_id" not in body
        assert body["best_rating"] is None
        assert body["last_cooked_at"] is None


# ---------------------------------------------------------------------------
# Tweak (new version) + diff — the core feature
# ---------------------------------------------------------------------------


class TestTweakAndDiff:
    @pytest.mark.asyncio
    async def test_tweak_creates_v2_and_diff_shows_change(self, user_factory, as_user) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            created = (await authed.post("/recipes", json=_recipe_payload())).json()
            recipe_id = created["id"]
            v1 = created["latest_version"]
            salt = next(i for i in v1["ingredients"] if i["name"] == "salt")

            # Tweak: bump salt 1 -> 2 tsp (carry its lineage_key), keep flour,
            # add a step.
            tweak = {
                "change_note": "More salt, longer bake",
                "ingredients": [
                    {"name": "flour", "quantity": 2, "unit": "cup",
                     "lineage_key": next(i["lineage_key"] for i in v1["ingredients"] if i["name"] == "flour")},
                    {"name": "salt", "quantity": 2, "unit": "tsp", "lineage_key": salt["lineage_key"]},
                ],
                "steps": [
                    {"instruction": "Cream butter and sugar."},
                    {"instruction": "Mix in dry ingredients."},
                    {"instruction": "Bake 2 minutes longer."},
                ],
            }
            v2 = (await authed.post(f"/recipes/{recipe_id}/versions", json=tweak)).json()
            assert v2["version_number"] == 2
            assert v2["parent_version_id"] == v1["id"]

            diff = (await authed.get(f"/recipes/{recipe_id}/versions/{v2['id']}/diff")).json()

        assert diff["from_version_number"] == 1
        assert diff["to_version_number"] == 2
        changed = [c for c in diff["ingredient_changes"] if c["change"] == "changed"]
        assert any(
            c["before"]["quantity"] == 1 and c["after"]["quantity"] == 2 for c in changed
        ), diff["ingredient_changes"]
        added_steps = [s for s in diff["step_changes"] if s["change"] == "added"]
        assert any("longer" in (s["after"] or "") for s in added_steps)

    @pytest.mark.asyncio
    async def test_diff_of_servings_and_times_only_tweak_is_not_identical(
        self, user_factory, as_user,
    ) -> None:
        # A tweak that changes only servings and cook time, keeping every
        # ingredient and step, must still show up in the diff.
        user = await user_factory()
        async with await as_user(user) as authed:
            created = (
                await authed.post("/recipes", json=_recipe_payload(servings="4", cook_minutes=30))
            ).json()
            recipe_id = created["id"]
            v1 = created["latest_version"]
            tweak = {
                "change_note": "Double batch",
                "servings": "8",
                "prep_minutes": v1["prep_minutes"],
                "cook_minutes": 45,
                "ingredients": [
                    {key: ing[key] for key in ("name", "quantity", "unit", "note", "lineage_key")}
                    for ing in v1["ingredients"]
                ],
                "steps": [{"instruction": step["instruction"]} for step in v1["steps"]],
            }
            v2 = (await authed.post(f"/recipes/{recipe_id}/versions", json=tweak)).json()
            diff = (await authed.get(f"/recipes/{recipe_id}/versions/{v2['id']}/diff")).json()
            first = (await authed.get(f"/recipes/{recipe_id}/versions/{v1['id']}/diff")).json()

        assert diff["ingredient_changes"] == []
        assert diff["step_changes"] == []
        assert diff["field_changes"] == [
            {"field": "servings", "before": "4", "after": "8"},
            {"field": "cook_minutes", "before": 30, "after": 45},
        ]
        # The first version has nothing before it: every field it sets is new.
        assert first["field_changes"] == [
            {"field": "servings", "before": None, "after": "4"},
            {"field": "prep_minutes", "before": None, "after": 15},
            {"field": "cook_minutes", "before": None, "after": 30},
        ]

    @pytest.mark.asyncio
    async def test_tweak_null_clears_servings_and_times(self, user_factory, as_user) -> None:
        # The tweak form sends every field; a field the user emptied arrives as
        # null and must be saved as cleared, not silently kept from the base.
        user = await user_factory()
        async with await as_user(user) as authed:
            created = (await authed.post("/recipes", json=_recipe_payload())).json()
            resp = await authed.post(
                f"/recipes/{created['id']}/versions",
                json={
                    "change_note": "No fixed yield",
                    "servings": None,
                    "prep_minutes": None,
                    "cook_minutes": None,
                    "ingredients": _TWEAK_CONTENT["ingredients"],
                    "steps": _TWEAK_CONTENT["steps"],
                },
            )
            latest = (await authed.get(f"/recipes/{created['id']}")).json()["latest_version"]
        assert resp.status_code == 201, resp.text
        body = resp.json()
        assert (body["servings"], body["prep_minutes"], body["cook_minutes"]) == (None, None, None)
        assert (latest["servings"], latest["prep_minutes"], latest["cook_minutes"]) == (None, None, None)

    @pytest.mark.asyncio
    async def test_tweak_omitting_fields_inherits_from_base(self, user_factory, as_user) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            created = (await authed.post("/recipes", json=_recipe_payload())).json()
            body = (
                await authed.post(
                    f"/recipes/{created['id']}/versions",
                    json={"change_note": "steps only", "cook_minutes": 13, **_TWEAK_CONTENT},
                )
            ).json()
        assert (body["servings"], body["prep_minutes"], body["cook_minutes"]) == ("24", 15, 13)

    @pytest.mark.asyncio
    async def test_timeline_lists_versions(self, user_factory, as_user) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            created = (await authed.post("/recipes", json=_recipe_payload())).json()
            recipe_id = created["id"]
            await authed.post(
                f"/recipes/{recipe_id}/versions",
                json={"change_note": "v2", **_TWEAK_CONTENT},
            )
            timeline = (await authed.get(f"/recipes/{recipe_id}/versions")).json()
        assert [v["version_number"] for v in timeline] == [1, 2]

    @pytest.mark.asyncio
    async def test_restore_copies_version_forward(self, user_factory, as_user) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            created = (await authed.post("/recipes", json=_recipe_payload())).json()
            recipe_id = created["id"]
            v1_id = created["latest_version"]["id"]
            # v2 with no ingredients.
            await authed.post(
                f"/recipes/{recipe_id}/versions",
                json={"change_note": "stripped", **_TWEAK_CONTENT},
            )
            # Restore v1 -> becomes v3 with v1's two ingredients.
            restored = (await authed.post(f"/recipes/{recipe_id}/versions/{v1_id}/restore")).json()
        assert restored["version_number"] == 3
        assert len(restored["ingredients"]) == 2


class TestVersionWritesSerialize:
    """Both version writers lock the recipe row before reading the max version number.

    Real concurrency needs Postgres row locks and two live transactions; these
    tests pin the contract (lock requested, numbers sequential) that makes it hold.
    """

    @staticmethod
    def _spy_get_by_id(monkeypatch: pytest.MonkeyPatch) -> list[bool]:
        from app.repositories.recipe import recipe_repository

        original = recipe_repository.get_by_id
        calls: list[bool] = []

        async def spy(db, recipe_id, user_id, *, for_update: bool = False):
            calls.append(for_update)
            return await original(db, recipe_id, user_id, for_update=for_update)

        monkeypatch.setattr(recipe_repository, "get_by_id", spy)
        return calls

    @pytest.mark.asyncio
    async def test_create_version_locks_recipe_and_numbers_sequentially(
        self, user_factory, as_user, monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            recipe_id = (await authed.post("/recipes", json=_recipe_payload())).json()["id"]
            calls = self._spy_get_by_id(monkeypatch)
            tweak = {"change_note": "tweak", **_TWEAK_CONTENT}
            v2 = (await authed.post(f"/recipes/{recipe_id}/versions", json=tweak)).json()
            v3 = (await authed.post(f"/recipes/{recipe_id}/versions", json=tweak)).json()

        assert [v2["version_number"], v3["version_number"]] == [2, 3]
        assert calls == [True, True]

    @pytest.mark.asyncio
    async def test_restore_version_locks_recipe(
        self, user_factory, as_user, monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            created = (await authed.post("/recipes", json=_recipe_payload())).json()
            recipe_id = created["id"]
            v1_id = created["latest_version"]["id"]
            calls = self._spy_get_by_id(monkeypatch)
            restored = (await authed.post(f"/recipes/{recipe_id}/versions/{v1_id}/restore")).json()

        assert restored["version_number"] == 2
        assert calls == [True]


class TestLibraryOrderAfterEdits:
    """The library lists most-recently-updated first; content changes bump a recipe up."""

    @staticmethod
    async def _titles(authed: AsyncClient) -> list[str]:
        items = (await authed.get("/recipes", params={"owner": "me"})).json()["items"]
        return [item["title"] for item in items]

    @staticmethod
    async def _two_recipes(authed: AsyncClient) -> tuple[dict, dict]:
        old = (await authed.post("/recipes", json=_recipe_payload(title="Older"))).json()
        new = (await authed.post("/recipes", json=_recipe_payload(title="Newer"))).json()
        return old, new

    @pytest.mark.asyncio
    async def test_tweak_moves_older_recipe_to_top(self, user_factory, as_user) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            old, _ = await self._two_recipes(authed)
            assert await self._titles(authed) == ["Newer", "Older"]
            await authed.post(
                f"/recipes/{old['id']}/versions",
                json={"change_note": "tweak", **_TWEAK_CONTENT},
            )
            assert await self._titles(authed) == ["Older", "Newer"]

    @pytest.mark.asyncio
    async def test_restore_moves_older_recipe_to_top(self, user_factory, as_user) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            old, _ = await self._two_recipes(authed)
            v1_id = old["latest_version"]["id"]
            resp = await authed.post(f"/recipes/{old['id']}/versions/{v1_id}/restore")
            assert resp.status_code == 201, resp.text
            assert await self._titles(authed) == ["Older", "Newer"]

    @pytest.mark.asyncio
    async def test_logging_a_cook_does_not_reorder(self, user_factory, as_user) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            old, _ = await self._two_recipes(authed)
            v1_id = old["latest_version"]["id"]
            cook = await authed.post(
                f"/recipes/{old['id']}/versions/{v1_id}/cooks", json={"rating": 4},
            )
            assert cook.status_code == 201, cook.text
            assert await self._titles(authed) == ["Newer", "Older"]


# ---------------------------------------------------------------------------
# Cook logs
# ---------------------------------------------------------------------------


class TestCookLogs:
    @pytest.mark.asyncio
    async def test_log_cook_sets_best_rating(self, user_factory, as_user) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            created = (await authed.post("/recipes", json=_recipe_payload())).json()
            recipe_id = created["id"]
            version_id = created["latest_version"]["id"]

            cook = await authed.post(
                f"/recipes/{recipe_id}/versions/{version_id}/cooks",
                json={"rating": 5, "outcome_notes": "Perfect."},
            )
            assert cook.status_code == 201, cook.text

            detail = (await authed.get(f"/recipes/{recipe_id}")).json()
        assert detail["best_rating"] == 5
        assert detail["last_cooked_at"] is not None

    @pytest.mark.asyncio
    async def test_cook_rating_out_of_range_rejected(self, user_factory, as_user) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            created = (await authed.post("/recipes", json=_recipe_payload())).json()
            recipe_id = created["id"]
            version_id = created["latest_version"]["id"]
            resp = await authed.post(
                f"/recipes/{recipe_id}/versions/{version_id}/cooks", json={"rating": 9},
            )
        assert resp.status_code == 422, resp.text

    @pytest.mark.asyncio
    async def test_list_cooks_with_other_recipes_version_is_404(self, user_factory, as_user) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            recipe_a = (await authed.post("/recipes", json=_recipe_payload())).json()
            recipe_b = (await authed.post("/recipes", json=_recipe_payload())).json()
            version_b = recipe_b["latest_version"]["id"]
            await authed.post(f"/recipes/{recipe_b['id']}/versions/{version_b}/cooks", json={"rating": 4})

            mismatched = await authed.get(f"/recipes/{recipe_a['id']}/versions/{version_b}/cooks")
            matching = await authed.get(f"/recipes/{recipe_b['id']}/versions/{version_b}/cooks")
        assert mismatched.status_code == 404, mismatched.text
        assert matching.status_code == 200 and len(matching.json()) == 1

    @staticmethod
    async def _create_recipe_with_cook(authed) -> tuple[str, str]:
        created = (await authed.post("/recipes", json=_recipe_payload())).json()
        recipe_id = created["id"]
        cook = await authed.post(
            f"/recipes/{recipe_id}/versions/{created['latest_version']['id']}/cooks",
            json={"rating": 4},
        )
        assert cook.status_code == 201, cook.text
        return recipe_id, cook.json()["id"]

    @pytest.mark.asyncio
    async def test_delete_cook_via_correct_recipe(self, user_factory, as_user) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            recipe_id, cook_id = await self._create_recipe_with_cook(authed)
            resp = await authed.delete(f"/recipes/{recipe_id}/cooks/{cook_id}")
            remaining = (await authed.get(f"/recipes/{recipe_id}/cooks")).json()
        assert resp.status_code == 204, resp.text
        assert remaining == []

    @pytest.mark.asyncio
    async def test_delete_cook_via_wrong_recipe_is_404_and_keeps_cook(
        self, user_factory, as_user,
    ) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            recipe_a, cook_a = await self._create_recipe_with_cook(authed)
            recipe_b, _ = await self._create_recipe_with_cook(authed)
            resp = await authed.delete(f"/recipes/{recipe_b}/cooks/{cook_a}")
            cooks_a = [c["id"] for c in (await authed.get(f"/recipes/{recipe_a}/cooks")).json()]
        assert resp.status_code == 404, resp.text
        assert cooks_a == [cook_a]

    @pytest.mark.asyncio
    async def test_delete_other_users_cook_is_404(self, user_factory, as_user) -> None:
        owner = await user_factory()
        intruder = await user_factory()
        async with await as_user(owner) as authed:
            recipe_id, cook_id = await self._create_recipe_with_cook(authed)
        async with await as_user(intruder) as other:
            resp = await other.delete(f"/recipes/{recipe_id}/cooks/{cook_id}")
        assert resp.status_code == 404, resp.text
        async with await as_user(owner) as authed:
            cooks = [c["id"] for c in (await authed.get(f"/recipes/{recipe_id}/cooks")).json()]
        assert cooks == [cook_id]


# ---------------------------------------------------------------------------
# Soft delete
# ---------------------------------------------------------------------------


class TestDeleteRecipe:
    @pytest.mark.asyncio
    async def test_delete_hides_from_list(self, user_factory, as_user) -> None:
        user = await user_factory()
        async with await as_user(user) as authed:
            recipe_id = (await authed.post("/recipes", json=_recipe_payload())).json()["id"]
            assert (await authed.delete(f"/recipes/{recipe_id}")).status_code == 204
            assert (await authed.get(f"/recipes/{recipe_id}")).status_code == 404
            listing = (await authed.get("/recipes")).json()["items"]
        assert listing == []
