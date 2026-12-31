# Import all models so that Alembic's env.py sees them when it imports this module.
# Order matters for forward references -- declare referenced tables before referencing ones.

from app.models.user.user import User  # noqa: F401
from app.models.user.refresh_session import RefreshSession  # noqa: F401
from app.models.system.client_error_report import ClientErrorReport  # noqa: F401
from app.models.food_log.place import Place  # noqa: F401
from app.models.food_log.visit import Visit  # noqa: F401
from app.models.food_log.deleted_record import DeletedRecord  # noqa: F401
from app.models.food_log.dish import Dish  # noqa: F401
from app.models.food_log.visit_media import VisitMedia  # noqa: F401
from app.models.food_log.place_merge import PlaceMerge  # noqa: F401

# Shared models from platform_shared. Importing them here registers their
# tables with ``Base.metadata`` so Alembic autogenerate sees them.
# platform_shared is canonical -- the app does not own these tables.
from platform_shared.db.models.audit_log import AuditLog  # noqa: F401
from platform_shared.db.models.auth_event import AuthEvent  # noqa: F401
from platform_shared.db.models.daily_usage_counter import DailyUsageCounter  # noqa: F401
from platform_shared.db.models.operator_seed import OperatorSeed  # noqa: F401
from platform_shared.db.models.review_account import ReviewAccount  # noqa: F401

# Add app-specific domain model imports below as you create them.
