"""WoW Forever sim export: internal, for the sim runner, in both serve-only and full-auth mode.

GET /wow/sim-export/members — each live level-60 member of the operator's guild:
class, race, spec, talents, equipped items with enchants, and a hash of those.
Members whose stored sheet can't be read are listed with the reason.

GET /wow/sim-export/cache — the cache keys of the results already stored for the
sheet each member wears now.
POST /wow/sim-export/results — one member's sim results. Posting the same again
changes nothing; stored results for an older sheet are dropped.

Who knows which recipe comes from the public ``GET /wow/guilds/{slug}/help``.

Needs ``Authorization: Bearer <SIM_EXPORT_TOKEN>``.

Errors:
  - 404 — no SIM_EXPORT_TOKEN is configured; or (``guild_not_found``) the guild
    isn't stored yet; or (``member_not_found``) a posted member isn't a level-60
    member with a readable sheet
  - 401 — missing or wrong token
  - 409 — (``stale_sheet``) the member's sheet changed since it was exported; or
    (``unknown_cache_key``) a result posted without numbers isn't stored
  - 422 — a malformed post
"""
from fastapi import APIRouter, Depends, HTTPException, Response, status

from app.core.sim_export_auth import require_sim_export_token
from app.core.wow_guild import GUILD_SLUG
from app.core.wow_sim_results import SIM_GUILD_NOT_FOUND, SIM_MEMBER_NOT_FOUND
from app.schemas.wow.sim_export.sim_export_response import SimExportResponse
from app.schemas.wow.sim_results.sim_cache_response import SimCacheResponse
from app.schemas.wow.sim_results.sim_member_submission import SimMemberSubmission
from app.schemas.wow.sim_results.sim_submission_response import SimSubmissionResponse
from app.services.wow.guild import guild_sim_export_service
from app.services.wow.guild.sim import sim_cache_service, sim_submit_service
from app.services.wow.guild.sim.sim_submission_error import SimSubmissionError

router = APIRouter(
    prefix="/wow/sim-export", tags=["wow"], dependencies=[Depends(require_sim_export_token)],
)


@router.get("/members", response_model=SimExportResponse)
async def get_sim_export_members(response: Response) -> SimExportResponse:
    export = await guild_sim_export_service.get_sim_export(GUILD_SLUG)
    if export is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail="guild_not_found")
    response.headers["Cache-Control"] = "no-store"
    return export


@router.get("/cache", response_model=SimCacheResponse)
async def get_sim_cache(response: Response) -> SimCacheResponse:
    cache = await sim_cache_service.get_cache(GUILD_SLUG)
    if cache is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail=SIM_GUILD_NOT_FOUND)
    response.headers["Cache-Control"] = "no-store"
    return cache


@router.post("/results", response_model=SimSubmissionResponse)
async def post_sim_results(submission: SimMemberSubmission) -> SimSubmissionResponse:
    try:
        return await sim_submit_service.submit(GUILD_SLUG, submission)
    except SimSubmissionError as refused:
        not_found = refused.code in (SIM_GUILD_NOT_FOUND, SIM_MEMBER_NOT_FOUND)
        code = status.HTTP_404_NOT_FOUND if not_found else status.HTTP_409_CONFLICT
        raise HTTPException(code, detail=refused.code) from refused
