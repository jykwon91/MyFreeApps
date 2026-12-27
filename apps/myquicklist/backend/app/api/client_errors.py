"""``POST /errors``: errors the phone app and the website report. The route lives in ``platform_shared``."""
from platform_shared.api.client_errors_router import build_client_errors_router
from platform_shared.core.client_error_limits import ClientErrorLimits
from platform_shared.services.client_error_report_service import build_client_error_prune_hook

from app.core.auth import current_user_optional
from app.core.config import settings
from app.db.session import get_db, unit_of_work
from app.models.system.client_error_report import ClientErrorReport

# Test helpers reset these, so E2E reruns from one IP aren't refused.
limits = ClientErrorLimits()

router = build_client_errors_router(
    current_user_optional=current_user_optional,
    get_db=get_db,
    unit_of_work_factory=unit_of_work,
    report_model=ClientErrorReport,
    limits=limits,
    # A browser may send reports only from the app's own website; phones send no Origin.
    allowed_origins=settings.cors_origins,
)

# Passed to create_app_lifespan as prune_client_errors.
prune_on_startup = build_client_error_prune_hook(unit_of_work_factory=unit_of_work, report_model=ClientErrorReport)
