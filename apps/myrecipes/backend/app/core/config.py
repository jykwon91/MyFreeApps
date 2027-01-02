"""MyRecipes application settings.

Inherits all common platform fields (database, auth, CORS, lockout, HIBP,
Turnstile, email, MinIO, Sentry, logging) from
platform_shared.core.settings.BaseAppSettings. Only app-specific fields
(app-level toggles) live here.

Multi-user design: public registration is enabled, mirroring the canonical
app (MyBookkeeper). New accounts verify their email before first login, and
every recipe row is scoped per-user. The full Tier-1 auth shell (TOTP,
lockout, HIBP, Turnstile, audit) is inherited from platform_shared.
"""

from platform_shared.core.settings import BaseAppSettings
from pydantic import Field


class Settings(BaseAppSettings):
    # ------------------------------------------------------------------
    # App-specific overrides of base defaults
    # ------------------------------------------------------------------
    jwt_lifetime_seconds: int = 1800  # 30 min
    frontend_url: str = "http://localhost:5180"
    cors_origins: list[str] = ["http://localhost:5180"]
    minio_bucket: str = "myrecipes-uploads"
    email_from_name: str = "MyRecipes"

    # ------------------------------------------------------------------
    # AI features (both optional, both keyed off ANTHROPIC_API_KEY):
    #   - photo import      POST /recipes/extract    (Claude vision)
    #   - web discovery     POST /discovery/search   (Claude + web search)
    # When ``anthropic_api_key`` is empty BOTH return 503 and the rest of the
    # app is unaffected. Unlike the canonical app (MyBookkeeper), MyRecipes
    # does NOT require a Claude key to boot — these are additive, not core.
    # Neither feature stores its input: the uploaded photo and the discovery
    # results are transient, living only in the HTTP response.
    # ------------------------------------------------------------------
    claude_timeout_seconds: float = 600.0
    # Reject oversized uploads before processing; accepted photos are downscaled
    # to Anthropic's vision target (~1568px long edge) before the API call.
    # Matches the 15 MB limit surfaced in the frontend dropzone copy.
    max_photo_upload_bytes: int = 15 * 1024 * 1024  # 15 MB

    # Daily cap on Claude calls per user (photo import, discovery search, reading a result),
    # counted in the database. Review accounts (``review_account`` rows, made only by the
    # CLI) get the lower cap. Both must be at least 1.
    daily_ai_cap: int = Field(default=100, ge=1)
    review_user_daily_cap: int = Field(default=25, ge=1)

    # ------------------------------------------------------------------
    # Test-only helpers — never set in production.
    # When true, /api/_test/* endpoints are mounted (rate-limit reset).
    # ------------------------------------------------------------------
    app_enable_test_helpers: bool = False

    # ------------------------------------------------------------------
    # Per-IP login throttle
    # ------------------------------------------------------------------
    login_rate_limit_threshold: int = 10
    login_rate_limit_window_seconds: int = 300

    # ------------------------------------------------------------------
    # TOTP enrollment branding — baked into the otpauth:// URI.
    # Ship-once-forever constants; changing them orphans existing enrollments.
    # ------------------------------------------------------------------
    totp_label: str = "MyRecipes"
    totp_issuer: str = "MyRecipes"


settings = Settings()
