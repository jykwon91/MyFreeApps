# Import all models so that Alembic's env.py sees them when it imports this module.
# Order matters for forward references -- declare referenced tables before referencing ones.

from app.models.user.user import User  # noqa: F401
from app.models.user.refresh_session import RefreshSession  # noqa: F401
from app.models.system.client_error_report import ClientErrorReport  # noqa: F401

# Shared models from platform_shared. Importing them here registers their
# tables with ``Base.metadata`` so Alembic autogenerate sees them.
# platform_shared is canonical -- the app does not own these tables.
from platform_shared.db.models.audit_log import AuditLog  # noqa: F401
from platform_shared.db.models.auth_event import AuthEvent  # noqa: F401
from platform_shared.db.models.daily_usage_counter import DailyUsageCounter  # noqa: F401
from platform_shared.db.models.review_account import ReviewAccount, retarget_user_foreign_key  # noqa: F401

# This app's user table is ``users``; the marker's foreign key follows it, as migration 0012 creates it.
retarget_user_foreign_key("users")

# App-specific domain models (MyRecipes). Order: parents before children for
# readability — SQLAlchemy resolves FK targets by table name, not import order.
from app.models.recipe.recipe import Recipe  # noqa: F401
from app.models.recipe.recipe_version import RecipeVersion  # noqa: F401
from app.models.recipe.recipe_ingredient import RecipeIngredient  # noqa: F401
from app.models.recipe.recipe_step import RecipeStep  # noqa: F401
from app.models.recipe.cook_log import CookLog  # noqa: F401
