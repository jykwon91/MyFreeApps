"""MyPizzaTracker application settings.

Inherits all common platform fields (database, auth, CORS, lockout, HIBP,
Turnstile, email, MinIO, Sentry, logging) from
platform_shared.core.settings.BaseAppSettings. Only app-specific fields
(seed user for single-user mode, app-level toggles) live here.

Single-user design: registration is disabled at the route level. On first
boot the lifespan seeds one user from SEED_USER_EMAIL + SEED_USER_PASSWORD_HASH.
The full Tier-1 auth shell (TOTP, lockout, audit) is preserved so security
primitives never need to be re-added if this app ever becomes multi-user.
"""

from platform_shared.core.settings import BaseAppSettings


class Settings(BaseAppSettings):
    # ------------------------------------------------------------------
    # App-specific overrides of base defaults
    # ------------------------------------------------------------------
    jwt_lifetime_seconds: int = 1800  # 30 min
    frontend_url: str = "http://localhost:5178"
    cors_origins: list[str] = ["http://localhost:5178"]
    minio_bucket: str = "mypizzatracker-uploads"
    email_from_name: str = "MyPizzaTracker"

    # ------------------------------------------------------------------
    # Single-user seed.
    # On first boot the lifespan creates this user if it doesn't exist.
    # In production both fields are required (boot guard fires if empty).
    # In dev/CI leave empty and the seed is skipped with a WARNING log.
    # ------------------------------------------------------------------
    seed_user_email: str = ""
    # bcrypt hash of the seed user's password. Generate via:
    #   python -c "import bcrypt, getpass; print(bcrypt.hashpw(getpass.getpass().encode(), bcrypt.gensalt()).decode())"
    seed_user_password_hash: str = ""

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
    # Ceiling on the public phone lookup, across every client
    # A busy drop opening brings ~30 orders in its first 5 minutes; the order
    # page looks the phone up once or twice each (debounced, 7+ digits), so
    # ~60 lookups. Each uvicorn worker (2) keeps its own count, so the real
    # ceiling is ~120 per 5 minutes: double that rush, and ~1,440 numbers an
    # hour for an enumerator, so a 10,000-number exchange takes ~7 hours.
    # Over the ceiling, only the name/usual pre-fill is skipped.
    # Accepted: one client can use up the ceiling and so turn off the
    # welcome-back pre-fill for every customer until the window passes.
    # Ordering itself is never blocked by it.
    # ------------------------------------------------------------------
    public_lookup_global_threshold: int = 60
    public_lookup_global_window_seconds: int = 300

    # ------------------------------------------------------------------
    # TOTP enrollment branding — baked into the otpauth:// URI.
    # Ship-once-forever constants; changing them orphans existing enrollments.
    # ------------------------------------------------------------------
    totp_label: str = "MyPizzaTracker"
    totp_issuer: str = "MyPizzaTracker"


settings = Settings()
