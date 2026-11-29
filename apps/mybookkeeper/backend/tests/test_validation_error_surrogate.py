"""The app has the shared JSON surrogate middleware: a refused body that holds a lone surrogate is a 422, not a 500."""
from __future__ import annotations

import json

from httpx import ASGITransport, AsyncClient

from app.main import app

LONE_SURROGATE = chr(0xD800)
REPLACEMENT = chr(0xFFFD)


async def test_a_refused_body_with_a_lone_surrogate_is_a_422_that_quotes_the_replacement() -> None:
    # The verify route has no rate limit or CAPTCHA, so this does not depend on shared limiter state.
    # json.dumps writes the surrogate as an escape; httpx would refuse to encode the character itself.
    body = json.dumps({"email": f"not-an-email{LONE_SURROGATE}"})
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post(
            "/auth/request-verify-token", content=body, headers={"content-type": "application/json"}
        )

    assert response.status_code == 422
    detail = response.json()["detail"]
    assert detail[0]["loc"] == ["body", "email"]
    assert detail[0]["input"] == f"not-an-email{REPLACEMENT}"
