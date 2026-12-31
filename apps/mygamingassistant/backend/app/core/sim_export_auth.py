"""The bearer token guarding the sim export (env: SIM_EXPORT_TOKEN)."""
from __future__ import annotations

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from platform_shared.core.constant_time import constant_time_equals

from app.core.config import settings

_bearer = HTTPBearer(auto_error=False)


def require_sim_export_token(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> None:
    """404 while no token is configured (the export is off), 401 without the right one."""
    if not settings.sim_export_token:
        raise HTTPException(status.HTTP_404_NOT_FOUND)
    if credentials is None or not constant_time_equals(
        credentials.credentials, settings.sim_export_token,
    ):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, headers={"WWW-Authenticate": "Bearer"})
