"""WoW Forever sim export: internal, for the sim runner, in both serve-only and full-auth mode.

GET /wow/sim-export/members — each live level-60 member of the operator's guild:
class, race, spec, talents, equipped items with enchants, and a hash of those.
Members whose stored sheet can't be read are listed with the reason.

Needs ``Authorization: Bearer <SIM_EXPORT_TOKEN>``.

Errors:
  - 404 — no SIM_EXPORT_TOKEN is configured; or (``guild_not_found``) the guild
    isn't stored yet
  - 401 — missing or wrong token
"""
from fastapi import APIRouter, Depends, HTTPException, Response, status

from app.core.sim_export_auth import require_sim_export_token
from app.core.wow_guild import GUILD_SLUG
from app.schemas.wow.sim_export.sim_export_response import SimExportResponse
from app.services.wow.guild import guild_sim_export_service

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
