"""The user manager the review-account commands create accounts through: MyQuickList's own ``UserManager``, built by the shared factory."""
from platform_shared.services.review_user_manager import build_review_user_manager_factory

from app.core.auth import UserManager
from app.models.user.user import User

build = build_review_user_manager_factory(UserManager, User)
