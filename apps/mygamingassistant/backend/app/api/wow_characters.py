"""WoW Forever "Your character" — PUBLIC, both serve-only and full-auth mode.

GET /wow/characters/{slug}             — the character sheet (gear with rolled stats)
GET /wow/characters/{slug}/render.png  — Blizzard's render, cropped to the character
GET /wow/characters/{slug}/quests/completed — the quest ids it has turned in (dungeon checklists)
GET /wow/characters/{slug}/quests/in-progress — the quests in its log (the Advisor page)

``slug`` is ``first-surname`` (Forever characters have no realm). Blizzard's
Profile API is read with MGA's client-credentials token — no player login —
and answers are cached in-process for a few minutes. Every fresh answer is
also stored (``character_lookup_service``): the character's last sheet and a
daily row of its numbers, for the guild pages.

Errors:
  - 400 — the slug isn't two names of letters
  - 404 — no character by that name (or no render for it)
  - 429 — too many lookups from this IP
  - 502 — Blizzard couldn't be reached or answered with an error
"""
import logging

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status

from app.core.rate_limit import ClientNetworkLimiter, check_client_network_limit
from app.core.wow_character import CHARACTER_CACHE_SECONDS, CHARACTER_RATE_LIMIT, CHARACTER_RATE_WINDOW_SECONDS
from app.schemas.wow.character.character_completed_quests import CharacterCompletedQuests
from app.schemas.wow.character.character_quests_in_progress import CharacterQuestsInProgress
from app.schemas.wow.character.character_response import CharacterResponse
from app.services.wow.character import character_lookup_service
from app.services.wow.character.character_lookup_error import CharacterLookupError
from app.services.wow.character.character_slug import normalize_character_slug

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/wow/characters", tags=["wow"])

character_limiter = ClientNetworkLimiter(max_attempts=CHARACTER_RATE_LIMIT, window_seconds=CHARACTER_RATE_WINDOW_SECONDS)
# Its own budget: an uncached render is the sheet's Blizzard calls plus a download
# and a crop, so unlimited it would bypass the sheet's limit.
character_render_limiter = ClientNetworkLimiter(
    max_attempts=CHARACTER_RATE_LIMIT, window_seconds=CHARACTER_RATE_WINDOW_SECONDS,
)
# Its own budget too: every dungeon page asks for it, so it mustn't eat the sheet's.
character_quests_limiter = ClientNetworkLimiter(
    max_attempts=CHARACTER_RATE_LIMIT, window_seconds=CHARACTER_RATE_WINDOW_SECONDS,
)



async def check_character_limit(request: Request) -> None:
    check_client_network_limit(character_limiter, request, "Character lookup")


async def check_character_render_limit(request: Request) -> None:
    check_client_network_limit(character_render_limiter, request, "Character render")


async def check_character_quests_limit(request: Request) -> None:
    check_client_network_limit(character_quests_limiter, request, "Character quests")


CHARACTER_NOT_FOUND = "character_not_found"
CHARACTER_RENDER_NOT_FOUND = "character_render_not_found"
CHARACTER_UPSTREAM_FAILED = "character_upstream_failed"
_CACHE_CONTROL = f"public, max-age={CHARACTER_CACHE_SECONDS}"


def _slug_or_400(raw: str) -> str:
    slug = normalize_character_slug(raw)
    if slug is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, detail="Give the character's first name and surname.")
    return slug


def _upstream_error(slug: str, exc: CharacterLookupError) -> HTTPException:
    if exc.status_code == status.HTTP_404_NOT_FOUND:
        return HTTPException(status.HTTP_404_NOT_FOUND, detail=CHARACTER_NOT_FOUND)
    logger.warning("wow character %s: Blizzard lookup failed: %s", slug, exc.summary())
    return HTTPException(status.HTTP_502_BAD_GATEWAY, detail=CHARACTER_UPSTREAM_FAILED)


@router.get("/{slug}", response_model=CharacterResponse, dependencies=[Depends(check_character_limit)])
async def get_character(slug: str, response: Response) -> CharacterResponse:
    slug = _slug_or_400(slug)
    try:
        character = await character_lookup_service.get_character(slug)
    except CharacterLookupError as exc:
        raise _upstream_error(slug, exc) from exc
    response.headers["Cache-Control"] = _CACHE_CONTROL
    return character


@router.get("/{slug}/render.png", response_class=Response, dependencies=[Depends(check_character_render_limit)])
async def get_character_render(slug: str) -> Response:
    slug = _slug_or_400(slug)
    try:
        png = await character_lookup_service.get_character_render(slug)
    except CharacterLookupError as exc:
        raise _upstream_error(slug, exc) from exc
    if png is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail=CHARACTER_RENDER_NOT_FOUND)
    return Response(content=png, media_type="image/png", headers={"Cache-Control": _CACHE_CONTROL})


@router.get("/{slug}/quests/completed", response_model=CharacterCompletedQuests, dependencies=[Depends(check_character_quests_limit)])
async def get_completed_quests(slug: str, response: Response) -> CharacterCompletedQuests:
    slug = _slug_or_400(slug)
    try:
        quests = await character_lookup_service.get_completed_quests(slug)
    except CharacterLookupError as exc:
        raise _upstream_error(slug, exc) from exc
    response.headers["Cache-Control"] = _CACHE_CONTROL
    return quests


@router.get("/{slug}/quests/in-progress", response_model=CharacterQuestsInProgress, dependencies=[Depends(check_character_quests_limit)])
async def get_quests_in_progress(slug: str, response: Response) -> CharacterQuestsInProgress:
    slug = _slug_or_400(slug)
    try:
        quests = await character_lookup_service.get_quests_in_progress(slug)
    except CharacterLookupError as exc:
        raise _upstream_error(slug, exc) from exc
    response.headers["Cache-Control"] = _CACHE_CONTROL
    return quests
