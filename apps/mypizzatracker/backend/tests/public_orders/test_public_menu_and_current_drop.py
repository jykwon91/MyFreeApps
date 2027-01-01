"""Tests for the public menu and the current-drop endpoints."""
from __future__ import annotations

import pytest
from httpx import AsyncClient

from public_order_helpers import create_active_drop, create_pizza, create_topping


@pytest.mark.asyncio
async def test_public_menu_excludes_inactive_items(
    client: AsyncClient, auth_client: AsyncClient,
):
    await create_pizza(auth_client, "La Clasica", "17.00")
    await create_pizza(auth_client, "La Toxica", "19.00", active=False)
    await create_topping(auth_client, "Mushrooms", "0")
    await create_topping(auth_client, "Truffle", "5.00", active=False)

    # Customer doesn't carry the owner's JWT.
    client.headers.pop("Authorization", None)
    resp = await client.get("/public/menu")
    assert resp.status_code == 200, resp.text
    body = resp.json()
    pizza_names = {p["name"] for p in body["pizzas"]}
    topping_names = {t["name"] for t in body["toppings"]}
    assert pizza_names == {"La Clasica"}
    assert topping_names == {"Mushrooms"}


@pytest.mark.asyncio
async def test_current_drop_404_when_no_active(
    client: AsyncClient, auth_client: AsyncClient,
):
    # Authoring a planning drop should not surface to public.
    await auth_client.post(
        "/drops",
        json={
            "date": "2026-12-25",
            "name": "Dec 25th",
            "slot_window_start": "11:00:00",
            "slot_window_end": "15:30:00",
        },
    )
    client.headers.pop("Authorization", None)
    resp = await client.get("/public/drops/current")
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_current_drop_returns_active_with_slots(
    client: AsyncClient, auth_client: AsyncClient,
):
    drop_id, slot_id = await create_active_drop(auth_client, max_pizzas=10)

    client.headers.pop("Authorization", None)
    resp = await client.get("/public/drops/current")
    assert resp.status_code == 200
    body = resp.json()
    assert body["id"] == drop_id
    assert body["name"] == "Dec 25th"
    assert len(body["slots"]) == 1
    assert body["slots"][0]["id"] == slot_id
    assert body["slots"][0]["remaining_pizzas"] == 10


@pytest.mark.asyncio
async def test_current_drop_remaining_per_slot_reflects_orders(
    client: AsyncClient, auth_client: AsyncClient,
):
    drop_id, slot_id = await create_active_drop(
        auth_client, pickup_time="12:00:00", max_pizzas=5,
    )
    other = await auth_client.post(
        f"/drops/{drop_id}/slots", json={"pickup_time": "13:00:00", "max_pizzas": 4},
    )
    assert other.status_code == 201, other.text
    other_id = other.json()["id"]
    empty = await auth_client.post(
        f"/drops/{drop_id}/slots", json={"pickup_time": "14:00:00", "max_pizzas": 3},
    )
    assert empty.status_code == 201, empty.text
    empty_id = empty.json()["id"]
    pizza_id = await create_pizza(auth_client, "La Clasica", "17.00")

    client.headers.pop("Authorization", None)
    for slot, phone, count in ((slot_id, "5125550011", 2), (other_id, "5125550012", 4)):
        placed = await client.post(
            "/public/orders",
            json={
                "drop_id": drop_id,
                "slot_id": slot,
                "customer_name": "A",
                "customer_phone": phone,
                "payment_method_tag": "cash",
                "pizzas": [
                    {"pizza_type_id": pizza_id, "topping_type_ids": []}
                    for _ in range(count)
                ],
            },
        )
        assert placed.status_code == 201, placed.text

    resp = await client.get("/public/drops/current")
    assert resp.status_code == 200
    slots = resp.json()["slots"]
    assert [s["id"] for s in slots] == [slot_id, other_id, empty_id]
    assert [s["remaining_pizzas"] for s in slots] == [3, 0, 3]
