"""Tests for placing a public order: happy path, pricing, customer upsert, capacity and rejections."""
from __future__ import annotations

from decimal import Decimal

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.customer.customer import Customer
from public_order_helpers import create_active_drop, create_pizza, create_topping


@pytest.mark.asyncio
async def test_place_order_happy_path(
    client: AsyncClient, auth_client: AsyncClient, db: AsyncSession,
):
    drop_id, slot_id = await create_active_drop(auth_client)
    pizza_id = await create_pizza(auth_client, "La Clasica", "17.00")
    topping_id = await create_topping(auth_client, "Mushrooms", "0")

    client.headers.pop("Authorization", None)
    resp = await client.post(
        "/public/orders",
        json={
            "drop_id": drop_id,
            "slot_id": slot_id,
            "customer_name": "Jonathan Castillo",
            "customer_phone": "(512) 555-1234",
            "payment_method_tag": "venmo",
            "pizzas": [
                {
                    "pizza_type_id": pizza_id,
                    "topping_type_ids": [topping_id],
                    "modifications_text": "extra crispy",
                },
            ],
        },
    )
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["status"] == "not_started"
    assert body["payment_status"] == "unpaid"
    assert body["payment_method_tag"] == "venmo"
    assert body["customer_name"] == "Jonathan Castillo"
    assert body["customer_phone"] == "5125551234"
    assert len(body["pizzas"]) == 1
    assert body["pizzas"][0]["pizza_name"] == "La Clasica"
    assert body["pizzas"][0]["toppings"] == ["Mushrooms"]
    assert body["pizzas"][0]["modifications_text"] == "extra crispy"
    assert Decimal(body["total"]) == Decimal("17.00")

    # Customer persisted with normalized phone.
    result = await db.execute(
        select(Customer).where(Customer.phone == "5125551234"),
    )
    customer = result.scalar_one()
    assert customer.name == "Jonathan Castillo"


@pytest.mark.asyncio
async def test_place_order_with_priced_topping_includes_topping_in_total(
    client: AsyncClient, auth_client: AsyncClient,
):
    drop_id, slot_id = await create_active_drop(auth_client)
    pizza_id = await create_pizza(auth_client, "La Toxica", "19.00")
    topping_id = await create_topping(auth_client, "Truffle", "5.00")

    client.headers.pop("Authorization", None)
    resp = await client.post(
        "/public/orders",
        json={
            "drop_id": drop_id,
            "slot_id": slot_id,
            "customer_name": "Bryan",
            "customer_phone": "5125550002",
            "payment_method_tag": "cash",
            "pizzas": [
                {
                    "pizza_type_id": pizza_id,
                    "topping_type_ids": [topping_id],
                },
            ],
        },
    )
    assert resp.status_code == 201, resp.text
    assert Decimal(resp.json()["total"]) == Decimal("24.00")


@pytest.mark.asyncio
async def test_repeat_customer_same_phone_reuses_row_and_updates_name(
    client: AsyncClient, auth_client: AsyncClient, db: AsyncSession,
):
    drop_id, slot_id = await create_active_drop(auth_client)
    pizza_id = await create_pizza(auth_client, "La Clasica", "17.00")

    client.headers.pop("Authorization", None)
    # First order under one name format
    r1 = await client.post(
        "/public/orders",
        json={
            "drop_id": drop_id,
            "slot_id": slot_id,
            "customer_name": "Jose",
            "customer_phone": "512-555-9999",
            "payment_method_tag": "zelle",
            "pizzas": [{"pizza_type_id": pizza_id, "topping_type_ids": []}],
        },
    )
    assert r1.status_code == 201

    # Second order, same phone, refined name
    r2 = await client.post(
        "/public/orders",
        json={
            "drop_id": drop_id,
            "slot_id": slot_id,
            "customer_name": "Jose P.",
            "customer_phone": "(512) 555-9999",
            "payment_method_tag": "zelle",
            "pizzas": [{"pizza_type_id": pizza_id, "topping_type_ids": []}],
        },
    )
    assert r2.status_code == 201

    result = await db.execute(
        select(Customer).where(Customer.phone == "5125559999"),
    )
    rows = result.scalars().all()
    assert len(rows) == 1
    assert rows[0].name == "Jose P."


@pytest.mark.asyncio
async def test_slot_capacity_exceeded_blocks_order(
    client: AsyncClient, auth_client: AsyncClient,
):
    drop_id, slot_id = await create_active_drop(auth_client, max_pizzas=2)
    pizza_id = await create_pizza(auth_client, "La Clasica", "17.00")

    client.headers.pop("Authorization", None)
    # First customer takes both spots
    r1 = await client.post(
        "/public/orders",
        json={
            "drop_id": drop_id,
            "slot_id": slot_id,
            "customer_name": "A",
            "customer_phone": "5125550001",
            "payment_method_tag": "cash",
            "pizzas": [
                {"pizza_type_id": pizza_id, "topping_type_ids": []},
                {"pizza_type_id": pizza_id, "topping_type_ids": []},
            ],
        },
    )
    assert r1.status_code == 201

    # Second customer is rejected.
    r2 = await client.post(
        "/public/orders",
        json={
            "drop_id": drop_id,
            "slot_id": slot_id,
            "customer_name": "B",
            "customer_phone": "5125550002",
            "payment_method_tag": "cash",
            "pizzas": [{"pizza_type_id": pizza_id, "topping_type_ids": []}],
        },
    )
    assert r2.status_code == 400
    assert "left" in r2.json()["detail"].lower()


@pytest.mark.asyncio
async def test_order_rejected_when_drop_not_active(
    client: AsyncClient, auth_client: AsyncClient,
):
    # Drop in planning -- not yet open.
    drop_resp = await auth_client.post(
        "/drops",
        json={
            "date": "2026-12-25",
            "name": "Dec 25th",
            "slot_window_start": "11:00:00",
            "slot_window_end": "15:30:00",
        },
    )
    drop_id = drop_resp.json()["id"]
    slot_resp = await auth_client.post(
        f"/drops/{drop_id}/slots",
        json={"pickup_time": "12:00:00", "max_pizzas": 6},
    )
    slot_id = slot_resp.json()["id"]
    pizza_id = await create_pizza(auth_client, "La Clasica", "17.00")

    client.headers.pop("Authorization", None)
    resp = await client.post(
        "/public/orders",
        json={
            "drop_id": drop_id,
            "slot_id": slot_id,
            "customer_name": "A",
            "customer_phone": "5125550001",
            "payment_method_tag": "cash",
            "pizzas": [{"pizza_type_id": pizza_id, "topping_type_ids": []}],
        },
    )
    assert resp.status_code == 400
    assert "planning" in resp.json()["detail"] or "not currently" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_order_rejected_with_inactive_pizza(
    client: AsyncClient, auth_client: AsyncClient,
):
    drop_id, slot_id = await create_active_drop(auth_client)
    pizza_id = await create_pizza(auth_client, "La Toxica", "19.00", active=False)

    client.headers.pop("Authorization", None)
    resp = await client.post(
        "/public/orders",
        json={
            "drop_id": drop_id,
            "slot_id": slot_id,
            "customer_name": "A",
            "customer_phone": "5125550001",
            "payment_method_tag": "cash",
            "pizzas": [{"pizza_type_id": pizza_id, "topping_type_ids": []}],
        },
    )
    assert resp.status_code == 400
    assert "available" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_order_rejected_with_slot_in_different_drop(
    client: AsyncClient, auth_client: AsyncClient,
):
    drop_a, slot_a = await create_active_drop(
        auth_client, pickup_time="12:00:00", name="A",
    )
    drop_b, slot_b = await create_active_drop(
        auth_client, pickup_time="13:00:00", name="B",
    )
    pizza_id = await create_pizza(auth_client, "La Clasica", "17.00")

    client.headers.pop("Authorization", None)
    resp = await client.post(
        "/public/orders",
        json={
            "drop_id": drop_a,
            "slot_id": slot_b,  # belongs to drop_b
            "customer_name": "A",
            "customer_phone": "5125550001",
            "payment_method_tag": "cash",
            "pizzas": [{"pizza_type_id": pizza_id, "topping_type_ids": []}],
        },
    )
    assert resp.status_code == 400
    assert "does not belong" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_order_rejected_with_no_pizzas(
    client: AsyncClient, auth_client: AsyncClient,
):
    drop_id, slot_id = await create_active_drop(auth_client)

    client.headers.pop("Authorization", None)
    resp = await client.post(
        "/public/orders",
        json={
            "drop_id": drop_id,
            "slot_id": slot_id,
            "customer_name": "A",
            "customer_phone": "5125550001",
            "payment_method_tag": "cash",
            "pizzas": [],
        },
    )
    # Pydantic min_length=1 surfaces a 422 before the service even sees it.
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_order_rejected_with_no_digits_phone(
    client: AsyncClient, auth_client: AsyncClient,
):
    drop_id, slot_id = await create_active_drop(auth_client)
    pizza_id = await create_pizza(auth_client, "La Clasica", "17.00")

    client.headers.pop("Authorization", None)
    resp = await client.post(
        "/public/orders",
        json={
            "drop_id": drop_id,
            "slot_id": slot_id,
            "customer_name": "A",
            "customer_phone": "no-digits-here",
            "payment_method_tag": "cash",
            "pizzas": [{"pizza_type_id": pizza_id, "topping_type_ids": []}],
        },
    )
    assert resp.status_code == 400
    assert "digit" in resp.json()["detail"].lower()
