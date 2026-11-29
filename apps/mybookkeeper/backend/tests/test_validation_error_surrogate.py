"""A refused body that holds a lone surrogate is a 422, not a 500 (the shared handler is installed)."""
from __future__ import annotations

import json

from httpx import ASGITransport, AsyncClient

from app.main import app


async def test_a_refused_body_with_a_lone_surrogate_is_a_422() -> None:
    # JSON carries the surrogate as an escape; httpx would refuse to encode it itself.
    body = json.dumps({"email": "a\ud800@example.com"})
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post(
            "/auth/forgot-password", content=body, headers={"content-type": "application/json"}
        )

    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "email"]
