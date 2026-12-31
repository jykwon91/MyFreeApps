"""Search over dish names, visit notes and place names, with the reaction filter and isolation."""
from __future__ import annotations

from food_log_support import SignedIn, make_dish, make_place, make_visit
from httpx import AsyncClient


async def _search(http: AsyncClient, who: SignedIn, **params: object) -> dict:
    response = await http.get("/search", params=params, headers=who.headers)
    assert response.status_code == 200, response.text
    return response.json()


async def test_a_dish_is_found_by_its_name_with_its_place_and_date(http: AsyncClient, owner: SignedIn) -> None:
    place = await make_place(http, owner, name="Casa Verde")
    visit = await make_visit(http, owner, place["id"], visited_at="2026-12-20T19:00:00Z")
    dish = await make_dish(http, owner, visit["id"], name="Enchiladas suizas")
    await make_dish(http, owner, visit["id"], name="Horchata")

    page = await _search(http, owner, q="enchiladas")

    assert len(page["items"]) == 1
    hit = page["items"][0]
    assert hit["dish_id"] == dish["id"]
    assert hit["dish_name"] == "Enchiladas suizas"
    assert hit["place_id"] == place["id"]
    assert hit["place_name"] == "Casa Verde"
    assert hit["visited_at"].startswith("2026-12-20T19:00")


async def test_a_dish_is_found_by_its_visits_notes(http: AsyncClient, owner: SignedIn) -> None:
    place = await make_place(http, owner)
    visit = await make_visit(http, owner, place["id"], notes="Perfect for a rainy birthday dinner")
    dish = await make_dish(http, owner, visit["id"], name="Tacos")

    page = await _search(http, owner, q="birthday")

    assert [row["dish_id"] for row in page["items"]] == [dish["id"]]


async def test_a_dish_is_found_by_its_place_name(http: AsyncClient, owner: SignedIn) -> None:
    place = await make_place(http, owner, name="Luigi's Trattoria")
    visit = await make_visit(http, owner, place["id"])
    dish = await make_dish(http, owner, visit["id"], name="Gnocchi")

    page = await _search(http, owner, q="trattoria")

    assert [row["dish_id"] for row in page["items"]] == [dish["id"]]


async def test_the_reaction_filter_uses_the_dish_reaction_or_else_the_visits(http: AsyncClient, owner: SignedIn) -> None:
    place = await make_place(http, owner, name="Mixed Grill")
    loved_visit = await make_visit(http, owner, place["id"], reaction="loved")
    skipped_visit = await make_visit(http, owner, place["id"], reaction="skip")
    loved_dish = await make_dish(http, owner, loved_visit["id"], name="Ribs")
    # The dish's own reaction wins over its visit's.
    skipped_but_loved = await make_dish(http, owner, skipped_visit["id"], name="Ribs special", reaction="loved")
    skipped_dish = await make_dish(http, owner, skipped_visit["id"], name="Ribs plain")

    loved = await _search(http, owner, q="ribs", reaction="loved")
    skipped = await _search(http, owner, q="ribs", reaction="skip")

    assert {row["dish_id"] for row in loved["items"]} == {loved_dish["id"], skipped_but_loved["id"]}
    assert [row["dish_id"] for row in skipped["items"]] == [skipped_dish["id"]]


async def test_search_never_returns_another_users_dishes(http: AsyncClient, owner: SignedIn, stranger: SignedIn) -> None:
    theirs = await make_visit(http, stranger, (await make_place(http, stranger, name="Secret Spot"))["id"], notes="secret recipe")
    await make_dish(http, stranger, theirs["id"], name="Secret sauce")

    for query in ("secret", "sauce", "spot"):
        assert (await _search(http, owner, q=query))["items"] == []


async def test_results_are_newest_visit_first_and_paged(http: AsyncClient, owner: SignedIn) -> None:
    place = await make_place(http, owner)
    days = ["2026-11-01", "2026-11-02", "2026-11-03"]
    for day in days:
        visit = await make_visit(http, owner, place["id"], visited_at=f"{day}T12:00:00Z")
        await make_dish(http, owner, visit["id"], name="Noodles")

    first = await _search(http, owner, q="noodles", limit=2)
    second = await _search(http, owner, q="noodles", limit=2, cursor=first["next_cursor"])

    assert [row["visited_at"][:10] for row in first["items"] + second["items"]] == list(reversed(days))
    assert first["has_more"] is True
    assert second["has_more"] is False


async def test_odd_query_text_is_a_plain_search_not_an_error(http: AsyncClient, owner: SignedIn) -> None:
    for query in ('"unterminated', "a & | ! b", "-only-negative", "(((", "\\"):
        assert (await _search(http, owner, q=query))["items"] == []


async def test_a_bad_cursor_and_a_missing_query_are_refused(http: AsyncClient, owner: SignedIn) -> None:
    assert (await http.get("/search", params={"q": "x", "cursor": "junk"}, headers=owner.headers)).status_code == 400
    assert (await http.get("/search", headers=owner.headers)).status_code == 422
    assert (await http.get("/search", params={"q": "x"})).status_code == 401
