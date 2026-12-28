"""The capture API through the real app, auth and database."""
from __future__ import annotations

import asyncio
import uuid

import pytest
from httpx import AsyncClient
from platform_shared.core.tracked_task import drain_tracked
from quick_list_support import SignedIn, capture, list_named, load_entry
from sqlalchemy import func, select

from app.core import rate_limit
from app.core.category_status import CategoryStatus
from app.core.quick_list_constants import MAX_LISTS_PER_USER
from app.core.starter_lists import STARTER_LISTS, UNSORTED_LIST_NAME
from app.db.session import unit_of_work
from app.models.quick_list.category_correction import CategoryCorrection
from app.models.quick_list.entry import Entry

_ID = "00000000-0000-4000-8000-000000000001"


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "/lists"),
        ("POST", "/lists"),
        ("PATCH", f"/lists/{_ID}"),
        ("GET", "/entries"),
        ("POST", "/entries"),
        ("PATCH", f"/entries/{_ID}"),
        ("DELETE", f"/entries/{_ID}"),
        ("POST", f"/entries/{_ID}/categorize"),
    ],
)
async def test_every_capture_route_needs_a_signed_in_user(http: AsyncClient, method: str, path: str) -> None:
    assert (await http.request(method, path, json={})).status_code == 401


async def test_the_first_list_load_seeds_unsorted_and_the_starter_lists_once(
    http: AsyncClient, owner: SignedIn,
) -> None:
    first = await http.get("/lists", headers=owner.headers)
    second = await http.get("/lists", headers=owner.headers)
    assert first.status_code == 200
    assert [row["name"] for row in first.json()] == [starter.name for starter in STARTER_LISTS]
    assert second.json() == first.json()
    system = [row for row in first.json() if row["is_system"]]
    assert [row["name"] for row in system] == [UNSORTED_LIST_NAME]


async def test_a_list_can_be_added_and_edited(http: AsyncClient, owner: SignedIn) -> None:
    created = await http.post(
        "/lists", json={"name": "Gift ideas", "kind": "checklist", "description": "Presents"}, headers=owner.headers,
    )
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["sort_order"] == len(STARTER_LISTS)
    assert body["is_system"] is False

    edited = await http.patch(
        f"/lists/{body['id']}", json={"description": "Presents for family"}, headers=owner.headers,
    )
    assert edited.status_code == 200
    assert edited.json()["description"] == "Presents for family"
    assert edited.json()["name"] == "Gift ideas"


async def test_each_list_counts_its_entries_that_are_not_done(
    http: AsyncClient, owner: SignedIn, stranger: SignedIn,
) -> None:
    await http.get("/lists", headers=owner.headers)
    groceries = await list_named(owner.user.id, "Groceries")
    eggs = await capture(http, owner, "eggs")
    milk = await capture(http, owner, "milk")
    await capture(http, owner, "stray thought")
    await capture(http, stranger, "someone else's note")
    await drain_tracked()
    for entry in (eggs, milk):
        await http.patch(f"/entries/{entry['id']}", json={"list_id": str(groceries.id)}, headers=owner.headers)
    await http.patch(f"/entries/{milk['id']}", json={"done": True}, headers=owner.headers)

    counts = {row["name"]: row["open_count"] for row in (await http.get("/lists", headers=owner.headers)).json()}
    assert counts["Groceries"] == 1
    assert counts[UNSORTED_LIST_NAME] == 1
    assert counts["App ideas"] == 0

    edited = await http.patch(f"/lists/{groceries.id}", json={"description": "Food"}, headers=owner.headers)
    assert edited.json()["open_count"] == 1
    created = await http.post("/lists", json={"name": "Books", "kind": "plain"}, headers=owner.headers)
    assert created.json()["open_count"] == 0


async def test_list_names_are_unique_per_user_whatever_their_case(
    http: AsyncClient, owner: SignedIn, stranger: SignedIn,
) -> None:
    await http.get("/lists", headers=owner.headers)
    duplicate = await http.post("/lists", json={"name": "groceries"}, headers=owner.headers)
    assert duplicate.status_code == 409
    other_user = await http.post("/lists", json={"name": "Shared name"}, headers=stranger.headers)
    mine = await http.post("/lists", json={"name": "Shared name"}, headers=owner.headers)
    assert other_user.status_code == 201
    assert mine.status_code == 201

    app_ideas = await list_named(owner.user.id, "App ideas")
    rename = await http.patch(f"/lists/{app_ideas.id}", json={"name": "GROCERIES"}, headers=owner.headers)
    assert rename.status_code == 409


async def test_unsorted_keeps_its_name_and_kind_but_takes_a_new_description(
    http: AsyncClient, owner: SignedIn,
) -> None:
    await http.get("/lists", headers=owner.headers)
    unsorted = await list_named(owner.user.id, UNSORTED_LIST_NAME)
    path = f"/lists/{unsorted.id}"
    assert (await http.patch(path, json={"name": "Inbox"}, headers=owner.headers)).status_code == 409
    assert (await http.patch(path, json={"kind": "checklist"}, headers=owner.headers)).status_code == 409
    described = await http.patch(path, json={"description": "Anything unclear"}, headers=owner.headers)
    assert described.status_code == 200


async def test_capture_returns_pending_in_unsorted_and_a_replay_returns_the_same_entry(
    http: AsyncClient, owner: SignedIn,
) -> None:
    client_id = uuid.uuid4()
    payload = {"text": "  tent footprint  ", "client_id": str(client_id), "captured_at": "2026-12-26T08:30:00-06:00"}
    first = await http.post("/entries", json=payload, headers=owner.headers)
    replay = await http.post("/entries", json={**payload, "text": "changed"}, headers=owner.headers)

    assert first.status_code == 201, first.text
    assert replay.status_code == 200
    body = first.json()
    assert body["category_status"] == CategoryStatus.PENDING
    assert body["text"] == "tent footprint"
    assert body["captured_at"].startswith("2026-12-26T14:30:00")
    assert replay.json()["id"] == body["id"]
    assert replay.json()["text"] == "tent footprint"
    unsorted = await list_named(owner.user.id, UNSORTED_LIST_NAME)
    assert body["list_id"] == str(unsorted.id)
    async with unit_of_work() as db:
        count = (await db.execute(select(func.count()).select_from(Entry).where(Entry.user_id == owner.user.id))).scalar_one()
    assert count == 1


@pytest.mark.parametrize(
    "payload",
    [
        {"text": "", "client_id": _ID},
        {"text": "   ", "client_id": _ID},
        {"text": "no client id"},
        {"text": "naive time", "client_id": _ID, "captured_at": "2026-12-26T08:30:00"},
        {"text": "extra field", "client_id": _ID, "user_id": _ID},
    ],
    ids=["empty", "blank", "no-client-id", "naive-time", "extra-field"],
)
async def test_capture_rejects_a_bad_body(http: AsyncClient, owner: SignedIn, payload: dict[str, str]) -> None:
    assert (await http.post("/entries", json=payload, headers=owner.headers)).status_code == 422


async def test_listing_filters_by_list_done_and_search_newest_first(http: AsyncClient, owner: SignedIn) -> None:
    older = await capture(http, owner, "Buy 100% cotton socks", captured_at="2026-12-20T10:00:00Z")
    newer = await capture(http, owner, "socks for camping", captured_at="2026-12-21T10:00:00Z")
    other = await capture(http, owner, "rewrite the parser", captured_at="2026-12-22T10:00:00Z")
    await http.patch(f"/entries/{older['id']}", json={"done": True}, headers=owner.headers)

    everything = (await http.get("/entries", headers=owner.headers)).json()
    assert [row["id"] for row in everything["items"]] == [other["id"], newer["id"], older["id"]]
    assert everything["has_more"] is False
    assert everything["next_cursor"] is None

    socks = (await http.get("/entries", params={"q": "SOCKS"}, headers=owner.headers)).json()
    assert {row["id"] for row in socks["items"]} == {older["id"], newer["id"]}
    # LIKE wildcards in the query are literal.
    percent = (await http.get("/entries", params={"q": "100%"}, headers=owner.headers)).json()
    assert [row["id"] for row in percent["items"]] == [older["id"]]

    open_items = (await http.get("/entries", params={"done": "false"}, headers=owner.headers)).json()
    assert {row["id"] for row in open_items["items"]} == {newer["id"], other["id"]}

    unsorted = await list_named(owner.user.id, UNSORTED_LIST_NAME)
    groceries = await list_named(owner.user.id, "Groceries")
    await http.patch(f"/entries/{newer['id']}", json={"list_id": str(groceries.id)}, headers=owner.headers)
    on_groceries = (await http.get("/entries", params={"list_id": str(groceries.id)}, headers=owner.headers)).json()
    assert [row["id"] for row in on_groceries["items"]] == [newer["id"]]
    on_unsorted = (await http.get("/entries", params={"list_id": str(unsorted.id)}, headers=owner.headers)).json()
    assert {row["id"] for row in on_unsorted["items"]} == {older["id"], other["id"]}


async def test_pages_follow_the_cursor_without_gaps_or_repeats(http: AsyncClient, owner: SignedIn) -> None:
    captured = [
        await capture(http, owner, f"note {n}", captured_at=f"2026-12-{10 + n:02d}T10:00:00Z") for n in range(5)
    ]
    # Two entries with the same capture time still page apart by id.
    captured.append(await capture(http, owner, "same time", captured_at="2026-12-14T10:00:00Z"))

    seen: list[str] = []
    cursor: str | None = None
    while True:
        params: dict[str, str | int] = {"limit": 2}
        if cursor:
            params["cursor"] = cursor
        page = (await http.get("/entries", params=params, headers=owner.headers)).json()
        seen.extend(row["id"] for row in page["items"])
        cursor = page["next_cursor"]
        if not page["has_more"]:
            break
    assert sorted(seen) == sorted(row["id"] for row in captured)
    assert len(seen) == len(set(seen))


async def test_a_cursor_the_list_did_not_hand_out_is_a_400(http: AsyncClient, owner: SignedIn) -> None:
    response = await http.get("/entries", params={"cursor": "not-a-cursor"}, headers=owner.headers)
    assert response.status_code == 400


async def test_moving_an_entry_records_a_correction(http: AsyncClient, owner: SignedIn) -> None:
    entry = await capture(http, owner, "headlamp batteries")
    await drain_tracked()
    camping = await list_named(owner.user.id, "Car camping ideas")

    moved = await http.patch(f"/entries/{entry['id']}", json={"list_id": str(camping.id)}, headers=owner.headers)
    assert moved.status_code == 200
    assert moved.json()["list_id"] == str(camping.id)
    assert moved.json()["category_status"] == CategoryStatus.CORRECTED
    assert moved.json()["category_error"] is None
    async with unit_of_work() as db:
        corrections = (
            await db.execute(select(CategoryCorrection).where(CategoryCorrection.user_id == owner.user.id))
        ).scalars().all()
    assert [(c.entry_id, c.list_id) for c in corrections] == [(uuid.UUID(entry["id"]), camping.id)]


async def test_editing_text_or_done_is_not_a_correction(http: AsyncClient, owner: SignedIn) -> None:
    entry = await capture(http, owner, "bananas")
    await drain_tracked()
    edited = await http.patch(
        f"/entries/{entry['id']}", json={"text": "ripe bananas", "done": True}, headers=owner.headers,
    )
    assert edited.status_code == 200
    assert edited.json()["text"] == "ripe bananas"
    assert edited.json()["done"] is True
    assert edited.json()["category_status"] != CategoryStatus.CORRECTED
    async with unit_of_work() as db:
        count = (
            await db.execute(select(func.count()).select_from(CategoryCorrection).where(CategoryCorrection.user_id == owner.user.id))
        ).scalar_one()
    assert count == 0


async def test_the_consume_tag_can_be_set_and_cleared(http: AsyncClient, owner: SignedIn) -> None:
    entry = await capture(http, owner, "Severance season 2")
    path = f"/entries/{entry['id']}"
    # Off a watch-and-listen list the tag is ignored, and the rest of the request still applies.
    ignored = await http.patch(path, json={"consume_tag": "show", "done": True}, headers=owner.headers)
    assert ignored.status_code == 200
    assert ignored.json()["consume_tag"] is None
    assert ignored.json()["done"] is True
    watch = await list_named(owner.user.id, "To watch and listen")
    moved = await http.patch(path, json={"list_id": str(watch.id), "consume_tag": "show"}, headers=owner.headers)
    assert moved.json()["consume_tag"] == "show"
    assert (await http.patch(path, json={"done": True}, headers=owner.headers)).json()["consume_tag"] == "show"
    assert (await http.patch(path, json={"consume_tag": None}, headers=owner.headers)).json()["consume_tag"] is None
    assert (await http.patch(path, json={"consume_tag": "book"}, headers=owner.headers)).status_code == 422


async def _correction_count(user_id: uuid.UUID) -> int:
    async with unit_of_work() as db:
        return int(
            (
                await db.execute(
                    select(func.count()).select_from(CategoryCorrection).where(CategoryCorrection.user_id == user_id)
                )
            ).scalar_one()
        )


async def test_moving_off_a_watch_list_clears_the_consume_tag(http: AsyncClient, owner: SignedIn) -> None:
    entry = await capture(http, owner, "The Bear")
    path = f"/entries/{entry['id']}"
    watch = await list_named(owner.user.id, "To watch and listen")
    apps = await list_named(owner.user.id, "App ideas")
    await http.patch(path, json={"list_id": str(watch.id), "consume_tag": "show"}, headers=owner.headers)
    moved = await http.patch(path, json={"list_id": str(apps.id)}, headers=owner.headers)
    assert moved.json()["consume_tag"] is None


async def test_confirming_unsorted_is_the_owners_decision(http: AsyncClient, owner: SignedIn) -> None:
    entry = await capture(http, owner, "random thought")
    await drain_tracked()
    unsorted = await list_named(owner.user.id, UNSORTED_LIST_NAME)
    assert (await load_entry(entry["id"])).category_status == CategoryStatus.FAILED

    kept = await http.patch(f"/entries/{entry['id']}", json={"list_id": str(unsorted.id)}, headers=owner.headers)
    assert kept.status_code == 200
    assert kept.json()["list_id"] == str(unsorted.id)
    assert kept.json()["category_status"] == CategoryStatus.CORRECTED
    assert kept.json()["category_error"] is None
    assert await _correction_count(owner.user.id) == 1


async def test_naming_the_current_list_of_a_settled_entry_changes_nothing(http: AsyncClient, owner: SignedIn) -> None:
    entry = await capture(http, owner, "trail mix")
    groceries = await list_named(owner.user.id, "Groceries")
    path = f"/entries/{entry['id']}"
    await http.patch(path, json={"list_id": str(groceries.id)}, headers=owner.headers)
    again = await http.patch(path, json={"list_id": str(groceries.id)}, headers=owner.headers)
    assert again.status_code == 200
    assert await _correction_count(owner.user.id) == 1


async def test_deleting_an_entry_deletes_its_correction(http: AsyncClient, owner: SignedIn) -> None:
    entry = await capture(http, owner, "rust borrow checker trick")
    software = await list_named(owner.user.id, "Software engineering solutions")
    await http.patch(f"/entries/{entry['id']}", json={"list_id": str(software.id)}, headers=owner.headers)

    assert (await http.delete(f"/entries/{entry['id']}", headers=owner.headers)).status_code == 204
    assert (await http.delete(f"/entries/{entry['id']}", headers=owner.headers)).status_code == 404
    assert await _correction_count(owner.user.id) == 0


async def test_two_simultaneous_captures_with_one_client_id_make_one_entry(
    http: AsyncClient, owner: SignedIn,
) -> None:
    payload = {"text": "double tap", "client_id": str(uuid.uuid4())}
    first, second = await asyncio.gather(
        http.post("/entries", json=payload, headers=owner.headers),
        http.post("/entries", json=payload, headers=owner.headers),
    )
    assert sorted([first.status_code, second.status_code]) == [200, 201]
    assert first.json()["id"] == second.json()["id"]
    async with unit_of_work() as db:
        count = (await db.execute(select(func.count()).select_from(Entry).where(Entry.user_id == owner.user.id))).scalar_one()
    assert count == 1


async def test_lists_stop_at_the_per_user_cap(http: AsyncClient, owner: SignedIn) -> None:
    await http.get("/lists", headers=owner.headers)
    for n in range(MAX_LISTS_PER_USER - len(STARTER_LISTS)):
        created = await http.post("/lists", json={"name": f"List {n}"}, headers=owner.headers)
        assert created.status_code == 201, created.text
        rate_limit.list_write_limiter.reset()
    over = await http.post("/lists", json={"name": "One too many"}, headers=owner.headers)
    assert over.status_code == 409


@pytest.mark.parametrize(
    ("limiter", "method", "path"),
    [
        ("list_write_limiter", "POST", "/lists"),
        ("list_write_limiter", "PATCH", f"/lists/{_ID}"),
        ("read_limiter", "GET", "/lists"),
        ("read_limiter", "GET", "/entries"),
        ("capture_limiter", "POST", "/entries"),
        ("entry_write_limiter", "PATCH", f"/entries/{_ID}"),
        ("entry_write_limiter", "DELETE", f"/entries/{_ID}"),
        ("manual_categorize_limiter", "POST", f"/entries/{_ID}/categorize"),
    ],
)
async def test_each_capture_route_refuses_a_user_past_their_budget(
    http: AsyncClient, owner: SignedIn, limiter: str, method: str, path: str,
) -> None:
    budget = getattr(rate_limit, limiter)
    for _ in range(budget.max_attempts):
        budget.check(str(owner.user.id))
    response = await http.request(method, path, json={"name": "x", "text": "x", "client_id": _ID}, headers=owner.headers)
    assert response.status_code == 429


async def test_one_user_never_sees_or_changes_anothers_entries_or_lists(
    http: AsyncClient, owner: SignedIn, stranger: SignedIn,
) -> None:
    theirs = await capture(http, stranger, "their private note")
    await http.get("/lists", headers=owner.headers)
    their_groceries = await list_named(stranger.user.id, "Groceries")
    mine = await capture(http, owner, "my note")

    listed = (await http.get("/entries", headers=owner.headers)).json()
    assert [row["id"] for row in listed["items"]] == [mine["id"]]
    by_their_list = (
        await http.get("/entries", params={"list_id": str(their_groceries.id)}, headers=owner.headers)
    ).json()
    assert by_their_list["items"] == []

    their_path = f"/entries/{theirs['id']}"
    assert (await http.patch(their_path, json={"done": True}, headers=owner.headers)).status_code == 404
    assert (await http.delete(their_path, headers=owner.headers)).status_code == 404
    assert (await http.patch(f"/lists/{their_groceries.id}", json={"description": "x"}, headers=owner.headers)).status_code == 404

    # Moving my entry onto their list is refused.
    onto_theirs = await http.patch(
        f"/entries/{mine['id']}", json={"list_id": str(their_groceries.id)}, headers=owner.headers,
    )
    assert onto_theirs.status_code == 404
    untouched = await load_entry(theirs["id"])
    assert untouched.done is False
    assert untouched.text == "their private note"
    assert {row["name"] for row in (await http.get("/lists", headers=owner.headers)).json()} == {
        starter.name for starter in STARTER_LISTS
    }


async def test_the_data_export_carries_lists_entries_and_corrections(http: AsyncClient, owner: SignedIn) -> None:
    entry = await capture(http, owner, "export me")
    apps = await list_named(owner.user.id, "App ideas")
    await http.patch(f"/entries/{entry['id']}", json={"list_id": str(apps.id)}, headers=owner.headers)

    export = (await http.get("/users/me/export", headers=owner.headers)).json()
    assert len(export["lists"]) == len(STARTER_LISTS)
    assert [row["text"] for row in export["entries"]] == ["export me"]
    assert [(row["list_id"], row["entry_text"]) for row in export["category_corrections"]] == [
        (str(apps.id), "export me"),
    ]
