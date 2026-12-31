"""Search what the owner ate.

    GET /search?q=&reaction=&cursor=&limit=   dishes whose name matches, and visits whose notes or place name match (a dish where
                                           there is one, the visit alone otherwise), with place and date

Every route needs the signed-in user (router-level dependency).
"""
from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.core.auth import current_active_user
from app.core.food_log_constants import DEFAULT_PAGE_SIZE, MAX_CURSOR_LENGTH, MAX_PAGE_SIZE, SEARCH_QUERY_MAX_LENGTH
from app.core.invalid_cursor_error import InvalidCursorError
from app.core.rate_limit import check_read_rate_limit
from app.core.reaction import Reaction
from app.models.user.user import User
from app.schemas.food_log.search_page import SearchPage
from app.services.food_log import search_service

router = APIRouter(prefix="/search", tags=["search"], dependencies=[Depends(current_active_user)])


@router.get("", response_model=SearchPage, dependencies=[Depends(check_read_rate_limit)])
async def search(
    user: User = Depends(current_active_user),
    q: str = Query(min_length=1, max_length=SEARCH_QUERY_MAX_LENGTH),
    reaction: Reaction | None = Query(default=None),
    cursor: str | None = Query(default=None, max_length=MAX_CURSOR_LENGTH),
    limit: int = Query(default=DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE),
) -> SearchPage:
    try:
        return await search_service.search(
            user.id, query=q.strip(), reaction=reaction.value if reaction else None, cursor=cursor, limit=limit,
        )
    except InvalidCursorError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
