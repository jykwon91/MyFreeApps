"""``POST /errors``: errors the phone app and the website report. The route lives in ``platform_shared``."""
from platform_shared.api.client_errors_router import build_client_errors_router

from app.core.auth import current_user_optional
from app.db.session import get_db, unit_of_work
from app.models.system.client_error_report import ClientErrorReport

router = build_client_errors_router(
    current_user_optional=current_user_optional,
    get_db=get_db,
    unit_of_work_factory=unit_of_work,
    report_model=ClientErrorReport,
)
