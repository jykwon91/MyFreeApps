from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse

from app.core.rate_limit import check_health_rate_limit
from app.repositories.system import health_repo

router = APIRouter()


@router.get("/health", dependencies=[Depends(check_health_rate_limit)])
async def health_check():
    """Health probe — DB connectivity + deploy version."""
    from app.main import GIT_COMMIT

    try:
        await health_repo.ping_database()
        return {"status": "ok", "database": "connected", "version": GIT_COMMIT}
    except Exception:
        return JSONResponse(
            status_code=503,
            content={"status": "degraded", "database": "unreachable", "version": GIT_COMMIT},
        )
