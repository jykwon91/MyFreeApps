"""WoW Forever guild page — PUBLIC, both serve-only and full-auth mode.

GET /wow/guilds/{slug} — a stored guild and its members (level, class, item
level, rank, leaderboard numbers), plus the milestones members were first to reach.
GET /wow/guilds/{slug}/sim — each member's simulated gear and enchant upgrades
and trade-offs per slot (posted by the sim runner; see ``wow_sim_export``).
GET /wow/guilds/{slug}/recipes?q= — the guild's known recipes whose name
contains ``q``, each with the members who know it.
GET /wow/guilds/{slug}/reputations?faction= — the factions members have met,
and each member's standing with one (default: the one most have met).
GET (and HEAD) /wow/guilds/{slug}/preview.png — the guild's link-preview picture (Open Graph
image), drawn from the stored guild; the generic WoW Forever card (302) when the
guild isn't stored or can't be drawn, so an unfurl never gets an error.
POST /wow/guilds/{slug}/refresh — "Refresh now": re-pull the roster and members
from Blizzard in the background (202), at most once per cooldown per guild.

Only the operator's guild (``GUILD_SLUG``) is served: any other slug is a 404.
Read from the database only: the guild is stored when someone looks up one of
its members on "Your character", and the scheduled roster refresh fills in the
rest.

Errors:
  - 404 (``guild_not_found``) — any slug but the operator's guild, or it is not stored
    yet; a gone guild's
    recipe search and reputation board find nothing
  - 422 — a recipe query shorter or longer than allowed, or holding control
    characters (Postgres refuses NUL)
  - 429 — too many look-ups (or refreshes) from this IP
"""
from fastapi import APIRouter, BackgroundTasks, HTTPException, Query, Request, Response, status
from fastapi.responses import RedirectResponse

from platform_shared.core.client_network import client_network_key

from app.core.guild_preview import CACHE_CONTROL, FALLBACK_IMAGE_PATH
from app.core.rate_limit import RateLimiter, check_with_retry_after
from app.core.wow_guild import (
    FACTION_ID_MAX,
    GUILD_QUERY_FORBIDDEN,
    GUILD_RATE_LIMIT,
    GUILD_RATE_WINDOW_SECONDS,
    GUILD_REFRESH_RATE_LIMIT,
    GUILD_REFRESH_RATE_WINDOW_SECONDS,
    GUILD_RECIPE_QUERY_MAX_LENGTH,
    GUILD_RECIPE_QUERY_MIN_LENGTH,
    GUILD_SLUG,
)
from app.schemas.wow.guild.guild_help_response import GuildHelpResponse
from app.schemas.wow.guild.guild_recipe_search_response import GuildRecipeSearchResponse
from app.schemas.wow.guild.guild_refresh_response import GuildRefreshResponse
from app.schemas.wow.guild.guild_reputation_response import GuildReputationResponse
from app.schemas.wow.guild.guild_response import GuildResponse
from app.schemas.wow.sim_results.guild_sim_response import GuildSimResponse
from app.services.wow.guild import (
    guild_help_service,
    guild_preview_service,
    guild_recipe_search_service,
    guild_refresh_service,
    guild_reputation_service,
    guild_view_service,
)
from app.services.wow.guild.sim import sim_read_service

router = APIRouter(prefix="/wow/guilds", tags=["wow"])

guild_limiter = RateLimiter(max_attempts=GUILD_RATE_LIMIT, window_seconds=GUILD_RATE_WINDOW_SECONDS)
guild_refresh_limiter = RateLimiter(max_attempts=GUILD_REFRESH_RATE_LIMIT, window_seconds=GUILD_REFRESH_RATE_WINDOW_SECONDS)

GUILD_NOT_FOUND = "guild_not_found"
RECIPE_QUERY_TOO_SHORT = "recipe_query_too_short"
RECIPE_QUERY_INVALID = "recipe_query_invalid"


def _checked_slug(slug: str, request: Request) -> str:
    """The per-network limit, then the slug lowercased; any guild but the operator's is a 404."""
    check_with_retry_after(guild_limiter, f"wow-guild:{client_network_key(request)}")
    slug = slug.lower()
    if slug != GUILD_SLUG:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail=GUILD_NOT_FOUND)
    return slug


def _checked_query(query: str, *, min_length: int, too_short: str, invalid: str) -> str:
    """The query stripped; too short once stripped, or holding control characters, is a 422."""
    query = query.strip()
    if len(query) < min_length:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, detail=too_short)
    if GUILD_QUERY_FORBIDDEN.search(query):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, detail=invalid)
    return query


@router.get("/{slug}", response_model=GuildResponse)
async def get_guild(slug: str, request: Request) -> GuildResponse:
    guild = await guild_view_service.get_guild(_checked_slug(slug, request))
    if guild is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail=GUILD_NOT_FOUND)
    return guild


@router.get("/{slug}/preview.png", response_class=Response, responses={200: {"content": {"image/png": {}}}})
# Some unfurlers check the image with HEAD first.
@router.head("/{slug}/preview.png", response_class=Response, include_in_schema=False)
async def get_guild_preview(slug: str, request: Request) -> Response:
    png = await guild_preview_service.get_preview_png(_checked_slug(slug, request))
    if png is None:
        return RedirectResponse(FALLBACK_IMAGE_PATH, status_code=status.HTTP_302_FOUND)
    return Response(content=png, media_type="image/png", headers={"Cache-Control": CACHE_CONTROL})


@router.get("/{slug}/help", response_model=GuildHelpResponse)
async def get_guild_help(slug: str, request: Request) -> GuildHelpResponse:
    """Each live member's equipped items and known recipe ability ids for the Help tab."""
    result = await guild_help_service.get_help(_checked_slug(slug, request))
    if result is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail=GUILD_NOT_FOUND)
    return result


@router.get("/{slug}/sim", response_model=GuildSimResponse)
async def get_guild_sim(slug: str, request: Request) -> GuildSimResponse:
    result = await sim_read_service.get_results(_checked_slug(slug, request))
    if result is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail=GUILD_NOT_FOUND)
    return result


@router.get("/{slug}/recipes", response_model=GuildRecipeSearchResponse)
async def search_guild_recipes(
    slug: str,
    request: Request,
    q: str = Query(min_length=GUILD_RECIPE_QUERY_MIN_LENGTH, max_length=GUILD_RECIPE_QUERY_MAX_LENGTH),
) -> GuildRecipeSearchResponse:
    checked = _checked_slug(slug, request)
    query = _checked_query(
        q, min_length=GUILD_RECIPE_QUERY_MIN_LENGTH, too_short=RECIPE_QUERY_TOO_SHORT, invalid=RECIPE_QUERY_INVALID,
    )
    result = await guild_recipe_search_service.search(checked, query)
    if result is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail=GUILD_NOT_FOUND)
    return result


@router.get("/{slug}/reputations", response_model=GuildReputationResponse)
async def get_guild_reputations(
    slug: str,
    request: Request,
    faction: int | None = Query(default=None, ge=1, le=FACTION_ID_MAX),
) -> GuildReputationResponse:
    result = await guild_reputation_service.standings(_checked_slug(slug, request), faction)
    if result is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail=GUILD_NOT_FOUND)
    return result


@router.post("/{slug}/refresh", response_model=GuildRefreshResponse, status_code=status.HTTP_202_ACCEPTED)
async def refresh_guild(
    slug: str, request: Request, response: Response, background: BackgroundTasks,
) -> GuildRefreshResponse:
    checked = _checked_slug(slug, request)
    check_with_retry_after(guild_refresh_limiter, f"wow-guild-refresh:{client_network_key(request)}")
    claim = await guild_refresh_service.claim(checked)
    if claim is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail=GUILD_NOT_FOUND)
    if not claim.started:
        response.status_code = status.HTTP_200_OK
        return GuildRefreshResponse(status="cooldown", retry_after_seconds=claim.retry_after_seconds)
    background.add_task(guild_refresh_service.run, claim)
    return GuildRefreshResponse(status="started", retry_after_seconds=claim.retry_after_seconds)
