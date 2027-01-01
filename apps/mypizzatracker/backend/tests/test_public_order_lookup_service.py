"""``public_service.build_public_order``: the lookup behind GET /public/orders/{order_token}."""
from __future__ import annotations

import uuid
from unittest.mock import AsyncMock

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.order.order import Order
from app.schemas.public.public_schemas import PublicOrderConfirmation
from app.services.public import public_service


@pytest.mark.asyncio
async def test_unknown_order_is_none(db: AsyncSession) -> None:
    assert await public_service.build_public_order(db, uuid.uuid4()) is None


@pytest.mark.asyncio
async def test_known_order_is_shaped_by_the_confirmation_builder(
    db: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    order_id = uuid.uuid4()
    order = Order(id=order_id)
    confirmation = AsyncMock(spec=PublicOrderConfirmation)
    get_order = AsyncMock(return_value=order)
    build = AsyncMock(return_value=confirmation)
    monkeypatch.setattr(public_service.order_repo, "get_order", get_order)
    monkeypatch.setattr(public_service, "build_order_confirmation", build)

    assert await public_service.build_public_order(db, order_id) is confirmation

    get_order.assert_awaited_once_with(db, order_id)
    build.assert_awaited_once_with(db, order)
