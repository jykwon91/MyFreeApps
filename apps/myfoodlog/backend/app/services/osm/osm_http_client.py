"""The one HTTP client the OpenStreetMap lookups share.

Built lazily with the identifying User-Agent the OSM usage policies ask for (a generic application name, no
personal data) and a hard timeout. Routes take it through ``get_osm_http`` so tests hand them a fake transport.
httpx logs each request URL at INFO, and these URLs carry the query text and the (rounded) point: the shared
``init_sentry`` (run at boot) raises those loggers to WARNING, which is what keeps them out of the log.
"""
import httpx

from app.core.food_log_constants import LOOKUP_TIMEOUT_SECONDS, OSM_USER_AGENT

_client: httpx.AsyncClient | None = None


def get_osm_http() -> httpx.AsyncClient:
    global _client
    if _client is None:
        _client = httpx.AsyncClient(
            timeout=LOOKUP_TIMEOUT_SECONDS, headers={"User-Agent": OSM_USER_AGENT}, follow_redirects=False,
        )
    return _client


async def close_osm_http() -> None:
    global _client
    if _client is not None:
        await _client.aclose()
        _client = None
