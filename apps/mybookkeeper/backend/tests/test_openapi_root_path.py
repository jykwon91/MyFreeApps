"""The API is served under ``/api``, which Caddy strips before uvicorn, so the docs must put it back.

Without ``root_path`` the Swagger page at ``/api/docs`` asks for ``/openapi.json`` (the website's
SPA, not the API) and "Try it out" calls paths with no ``/api`` prefix. Routes must still match
the stripped paths Caddy and the Vite dev proxy forward.
"""
import httpx

from app.core.config import settings
from app.main import app


async def test_the_docs_point_at_the_public_prefix() -> None:
    assert settings.backend_root_path == "/api"
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        schema = await client.get("/openapi.json")
        page = await client.get("/docs")
    assert schema.json()["servers"] == [{"url": "/api"}]
    assert "url: '/api/openapi.json'" in page.text


async def test_paths_stripped_by_the_proxy_still_match() -> None:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        version = await client.get("/version")
        signed_out = await client.get("/users/me")
    assert version.status_code == 200
    assert signed_out.status_code == 401
