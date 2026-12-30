"""Shared helpers for the public order API tests (create menu items and an active drop)."""
from __future__ import annotations

from httpx import AsyncClient


async def create_pizza(
    auth_client: AsyncClient, name: str, price: str, active: bool = True,
) -> str:
    resp = await auth_client.post(
        "/menu/pizzas",
        json={"name": name, "price": price, "description": None, "active": active},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()["id"]


async def create_topping(
    auth_client: AsyncClient, name: str, price_delta: str, active: bool = True,
) -> str:
    resp = await auth_client.post(
        "/menu/toppings",
        json={"name": name, "price_delta": price_delta, "active": active},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()["id"]


async def create_active_drop(
    auth_client: AsyncClient,
    *,
    pickup_time: str = "12:00:00",
    max_pizzas: int = 6,
    name: str = "Dec 25th",
) -> tuple[str, str]:
    drop_resp = await auth_client.post(
        "/drops",
        json={
            "date": "2026-12-25",
            "name": name,
            "slot_window_start": "11:00:00",
            "slot_window_end": "15:30:00",
        },
    )
    assert drop_resp.status_code == 201, drop_resp.text
    drop_id = drop_resp.json()["id"]

    slot_resp = await auth_client.post(
        f"/drops/{drop_id}/slots",
        json={"pickup_time": pickup_time, "max_pizzas": max_pizzas},
    )
    assert slot_resp.status_code == 201, slot_resp.text
    slot_id = slot_resp.json()["id"]

    activate = await auth_client.patch(
        f"/drops/{drop_id}", json={"status": "active"},
    )
    assert activate.status_code == 200, activate.text
    return drop_id, slot_id
