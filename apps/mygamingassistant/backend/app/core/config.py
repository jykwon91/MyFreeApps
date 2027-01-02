"""MyGamingAssistant application settings.

Inherits all common platform fields (database, auth, CORS, lockout, HIBP,
Turnstile, email, MinIO, Sentry, logging) from
platform_shared.core.settings.BaseAppSettings. Only MGA-specific fields
(seed user for single-user mode, lineup limits) live here.

Single-user design: registration is disabled at the route level. On first
boot the lifespan seeds one user from SEED_USER_EMAIL + SEED_USER_PASSWORD_HASH.
The full Tier-1 auth shell (TOTP, lockout, audit) is preserved so security
primitives never need to be re-added if this app ever becomes multi-user.
"""


from pydantic import Field, field_validator
from platform_shared.core.settings import BaseAppSettings

from app.core.wow_sim_export import SIM_EXPORT_TOKEN_MIN_LENGTH


class Settings(BaseAppSettings):
    # ------------------------------------------------------------------
    # Serve-only deployment mode (env: SERVE_ONLY).
    # ------------------------------------------------------------------
    # When True, MGA runs as a PUBLIC READ-ONLY lineup library with an
    # OPERATOR-ONLY sign-in (players stay anonymous):
    #   - Mounted for the operator: JWT login/logout, the TOTP routes
    #     (login + 2FA setup/verify/disable/status), GET /users/me and the
    #     feature-request triage API (superuser only).
    #   - NOT mounted (404 — fail closed, never present-but-bypassed):
    #     register, forgot/reset-password, verify, the rest of /users, and
    #     every write router (lineup/package/capture/source/scheduler/admin).
    #   - The seed-operator user IS created; SEED_USER_* are REQUIRED in
    #     production, as in full-auth mode.
    #   - The Turnstile + email boot guards are skipped (login has no CAPTCHA
    #     and forgot-password is not mounted), so TURNSTILE_* / EMAIL_*/SMTP_*
    #     are NOT required for boot. The one email sent, "two-step sign-in was
    #     turned off", logs an ERROR if it can't be sent.
    # This is the production shape: the operator authors lineups LOCALLY
    # (full auth) and seeds prod via the ``import-lineups`` CLI.
    #
    # When False (the default — local dev / CI), MGA keeps its full
    # public-read / auth-write behavior unchanged: every auth + write route
    # is mounted and the seed user + boot guards behave exactly as today.
    #
    # The matching frontend build flag is VITE_SERVE_ONLY (wired through the
    # docker build-args chain — see docker/caddy.Dockerfile + docker-compose.yml).
    serve_only: bool = False

    # ------------------------------------------------------------------
    # MGA-specific overrides of base defaults
    # ------------------------------------------------------------------
    jwt_lifetime_seconds: int = 1800  # 30 min — same as MJH
    frontend_url: str = "http://localhost:5176"
    cors_origins: list[str] = ["http://localhost:5176"]
    minio_bucket: str = "mygamingassistant-screenshots"
    email_from_name: str = "MyGamingAssistant"

    # ------------------------------------------------------------------
    # Public object base URL for the lineup library (R2 read serving).
    # EMPTY is the current production mode: clip/screenshot read URLs are
    # PRESIGNED against the R2 S3 endpoint (always reachable; CSP already allows
    # *.r2.cloudflarestorage.com). Only accepted/public clips reach prod and the
    # API presigns each URL per request — no edge cache, but R2 egress is free.
    #
    # Set this ONLY to a BOUND R2 custom domain (e.g. https://mga-clips.myfreeapps.org):
    # read URLs then become plain CDN URLs ``{base}/{key}`` (unsigned, edge-cached).
    # Binding requires the myfreeapps.org DNS zone on Cloudflare, which it is not
    # (Porkbun) — so this stays empty until the zone migration. An unbound value dead-links every clip;
    # the lifespan now fails loud at boot if the host does not resolve (see
    # app/core/media_public_base_url_guard.py). Also empty in local
    # dev / CI, where storage is MinIO. See lineup_url_signing._sign_screenshot_url.
    # ------------------------------------------------------------------
    minio_public_base_url: str = ""

    # ------------------------------------------------------------------
    # Single-user seed (MGA-specific — no equivalent in MBK/MJH).
    # On first boot the lifespan creates this user if it doesn't exist.
    # In production both fields are required (boot guard fires if empty).
    # In dev/CI leave empty and the seed is skipped with a WARNING log.
    # ------------------------------------------------------------------
    seed_user_email: str = ""
    # bcrypt hash of the seed user's password. Generate via:
    #   python -c "import bcrypt, getpass; print(bcrypt.hashpw(getpass.getpass().encode(), bcrypt.gensalt()).decode())"
    seed_user_password_hash: str = ""

    # ------------------------------------------------------------------
    # MGA AI (Claude classifier for lineup extraction — PR 5+)
    # ANTHROPIC_API_KEY is required when ENABLE_CLASSIFIER=true.
    # The shared lifespan guard fires at startup if the key is missing and classifier enabled.
    # Override CLAUDE_CLASSIFIER_MODEL in dev/test to use a cheaper model.
    # ------------------------------------------------------------------
    claude_classifier_model: str = "claude-haiku-4-5-20251001"
    # Set ENABLE_CLASSIFIER=false to land lineups without auto-classification.
    # When false, lineups arrive in pending_review with no suggestions.
    enable_classifier: bool = True

    # ------------------------------------------------------------------
    # WoW Forever item reader (POST /wow/items/extract — PUBLIC, both modes).
    # Reads an in-game item tooltip (screenshot or pasted text) into
    # structured stats with Claude. Reuses ANTHROPIC_API_KEY. Anonymous in
    # serve-only prod, so it is gated by (in order): availability → per-IP
    # limit → Turnstile → input validation → durable global daily cap.
    # Deliberately NO boot guard: without ANTHROPIC_API_KEY (or, in serve-only
    # / production, without TURNSTILE_SECRET_KEY) the endpoint answers 503
    # ``item_reader_unavailable`` and the UI falls back to manual entry.
    # Scoring is deterministic frontend code, not AI.
    # ------------------------------------------------------------------
    claude_item_extractor_model: str = "claude-haiku-4-5-20251001"
    item_extract_max_image_bytes: int = 5 * 1024 * 1024  # 5 MB
    item_extract_max_text_chars: int = 4000
    # Per-IP throttle (in-process; bounds one caller).
    item_extract_rate_limit_threshold: int = Field(20, ge=1)
    item_extract_rate_limit_window_seconds: int = 3600
    # Global Claude calls per UTC day, across restarts + workers (DB-backed,
    # daily_usage_counters). 0 turns the reader off (503).
    wow_extract_daily_cap: int = 300

    # ------------------------------------------------------------------
    # WoW Forever feature requests (POST /wow/feature-requests — PUBLIC, both
    # modes). Claude refines an anonymous request into a user story; same
    # gating shape as the item reader (availability 503
    # ``feature_requests_unavailable`` → per-IP limits → Turnstile → inbox
    # guard → durable daily cap on its own bucket). No boot guard.
    # ------------------------------------------------------------------
    claude_feature_refiner_model: str = "claude-haiku-5-5"
    # Global Claude refinements per UTC day (daily_usage_counters). 0 = off (503).
    wow_feature_request_daily_cap: int = 100
    wow_feature_submit_rate_limit_per_hour: int = Field(5, ge=1)
    wow_feature_submit_rate_limit_per_day: int = Field(20, ge=1)
    wow_feature_vote_rate_limit_per_hour: int = Field(60, ge=1)

    # ------------------------------------------------------------------
    # WoW Forever "Ask" chat relay (POST /wow/chat/turn — PUBLIC, both modes).
    # A stateless relay: the browser sends the conversation, the server adds
    # its own system prompt + fixed tools, calls Claude and returns the reply
    # with a signed ticket; the browser runs the tool calls against its
    # bundled game data. Same availability rule as the item reader (503
    # ``chat_unavailable`` without ANTHROPIC_API_KEY, with a cap <= 0, or —
    # serve-only / production — without TURNSTILE_SECRET_KEY). No boot guard.
    # ------------------------------------------------------------------
    # The chat sends thinking "disabled": an override must be a model that accepts it,
    # such as Haiku (others can answer 400).
    claude_wow_chat_model: str = "claude-haiku-5-5"
    wow_chat_max_tokens: int = 800
    # Weighted Claude tokens per UTC day (input + 5 x output; cache reads
    # count 1/10), across restarts + workers (daily_usage_counters). 0 = off.
    wow_chat_daily_token_cap: int = 2_500_000
    # The same budget per network (IPv4 / IPv6 /64), keyed by an HMAC. 0 = off.
    wow_chat_ip_daily_token_cap: int = 250_000
    # In-process per-IP limits: new questions per hour / day, tool rounds per hour.
    wow_chat_turn_rate_limit_per_hour: int = Field(20, ge=1)
    wow_chat_turn_rate_limit_per_day: int = Field(60, ge=1)
    wow_chat_continuation_rate_limit_per_hour: int = Field(60, ge=1)

    # ------------------------------------------------------------------
    # WoW Forever sim export (GET /wow/sim-export/members, both modes): the
    # sim runner's bearer token. Empty = the export is off (404). A secret:
    # never log it. A token too short to be safe refuses to boot.
    # ------------------------------------------------------------------
    sim_export_token: str = ""

    @field_validator("sim_export_token")
    @classmethod
    def _sim_export_token_is_long_enough(cls, value: str) -> str:
        if value and len(value) < SIM_EXPORT_TOKEN_MIN_LENGTH:
            raise ValueError(f"SIM_EXPORT_TOKEN must be at least {SIM_EXPORT_TOKEN_MIN_LENGTH} characters")
        return value

    # ------------------------------------------------------------------
    # Test-only helpers — never set in production.
    # When true, /api/_test/* endpoints are mounted (rate-limit reset,
    # seed lineup for E2E tests). Guarded by the mga_enable_test_helpers flag.
    # ------------------------------------------------------------------
    mga_enable_test_helpers: bool = False

    # ------------------------------------------------------------------
    # Discord bot (HTTP-interactions, no gateway — PR 2+).
    # Set DISCORD_ENABLED=true to activate; all three vars below become
    # required in production and the /discord/interactions route is mounted.
    # When false (the default) the route is absent (404) and none of the
    # Discord vars are read.
    # ------------------------------------------------------------------
    discord_enabled: bool = False
    # Application ID from the Discord Developer Portal → General Information.
    discord_application_id: str = ""
    # Public key (hex) from the Developer Portal — used to verify Ed25519
    # signatures on every incoming interaction.
    discord_public_key: str = ""
    # Unsigned or badly signed interactions per client network a minute. Only a
    # request that fails the signature check is counted: every real interaction
    # comes from Discord's servers, so a per-network budget on those would be one
    # switch any Discord user could trip for everyone.
    discord_interactions_rate_limit_per_minute: int = Field(600, ge=1)
    # Signed interactions per Discord user a minute (autocomplete sends one per keystroke).
    discord_interactions_per_user_per_minute: int = Field(120, ge=1)
    # Bot token — used by the REST client (bulk_overwrite_*_commands, follow-ups).
    # Treat as a secret: never log it. Plain str matches the existing convention
    # in this codebase (all secrets are str, not SecretStr — see minio_secret_key
    # and turnstile_secret_key in BaseAppSettings).
    discord_bot_token: str = ""
    # Optional: register commands to a single guild for instant propagation in
    # dev (guild commands update in <1s vs ~1h for global). Set to the Discord
    # guild/server ID of your dev server. Leave empty to always register
    # globally.
    discord_dev_guild_id: str = ""

    # ------------------------------------------------------------------
    # Per-IP login throttle — matches MJH defaults
    # ------------------------------------------------------------------
    login_rate_limit_threshold: int = Field(10, ge=1)
    login_rate_limit_window_seconds: int = 300

    # ------------------------------------------------------------------
    # Signed-out public reads: ONE budget per IPv6 /48, or per IPv4 address
    # (``wide_network_only``, no per-/64 tier). Generous: they only stop a
    # flood. Reads are the game catalogue, lineups and packages, map captures,
    # AH prices, server status and the feature board; assets are the in-game
    # icons, satellite tiles and Discord raid art, of which one page can load
    # hundreds. Sized for the whole Discord Activity behind one address: its
    # users reach the site through Discord's proxy, so many of them share a
    # budget. Per /48 rather than per /64 because a per-/64 budget this large
    # separates nobody, and would let one /48 make a key per request.
    # A refusal logs a throttled WARNING naming the route.
    # ------------------------------------------------------------------
    public_read_rate_limit_threshold: int = Field(6000, ge=1)
    public_read_rate_limit_window_seconds: int = Field(300, ge=1)
    public_asset_rate_limit_threshold: int = Field(30000, ge=1)
    public_asset_rate_limit_window_seconds: int = Field(300, ge=1)

    # ------------------------------------------------------------------
    # TOTP enrollment branding — baked into the otpauth:// URI.
    # Ship-once-forever constants; changing them orphans existing enrollments.
    # ------------------------------------------------------------------
    totp_label: str = "MyGamingAssistant"
    totp_issuer: str = "MyGamingAssistant"

    # ------------------------------------------------------------------
    # Lineup limits
    # ------------------------------------------------------------------
    max_lineup_screenshot_bytes: int = 10 * 1024 * 1024  # 10 MB per screenshot

    # ------------------------------------------------------------------
    # Ingestion pipeline (PR 4+)
    # ------------------------------------------------------------------
    # Directory where yt-dlp downloads video files before ffmpeg extraction.
    # The ingestion orchestrator cleans up files after processing each video.
    # Ensure this path has >= INGESTION_DOWNLOAD_DIR_MAX_GB of free space.
    ingestion_download_dir: str = "/tmp/mga-ingestion"
    # Disk cap in GB — ingestion refuses to start if free space falls below this.
    # Operator can raise this if they have more disk; lower values are risky
    # for long-form videos (CS2 full-map videos can exceed 1 GB each).
    ingestion_download_dir_max_gb: int = 10
    # Optional: pass through to yt-dlp's --cookies-from-browser equivalent so
    # YouTube's "Sign in to confirm you're not a bot" challenges can be bypassed
    # using the operator's already-authenticated browser session. Accepts a
    # browser name yt-dlp supports — chrome, firefox, edge, safari, chromium,
    # opera, brave, vivaldi, whale. Empty (default) disables cookie injection,
    # which is the right shape for CI / fresh deploys where no browser exists.
    youtube_cookies_from_browser: str = ""
    # Optional: path to a Netscape cookies.txt file exported from a logged-in
    # YouTube session. Takes precedence over YOUTUBE_COOKIES_FROM_BROWSER when
    # set — bypasses Chrome's DPAPI encryption entirely (Chrome 127+ App-Bound
    # Encryption breaks yt-dlp's browser cookie extraction on Windows). Export
    # using a browser extension ("Get cookies.txt LOCALLY") and re-export every
    # few weeks when YouTube rotates the session. Empty (default) disables file
    # cookie injection and falls back to YOUTUBE_COOKIES_FROM_BROWSER.
    youtube_cookies_file: str = ""

    # ------------------------------------------------------------------
    # Pane-editor wide-source window (for the trim editor)
    # ------------------------------------------------------------------
    # Seconds of padding kept BEFORE the chapter when extracting the
    # ``*_url_original`` source clip the trim editor reads from. The operator
    # can drag the trim slider into this pre-chapter padding to grab frames
    # the original ingest cut left behind (typical use: 1-2s of approach /
    # setup that the chapter title misses).
    clip_source_pre_seconds: float = 7.5
    # Seconds of padding kept AFTER the chapter, symmetric to the pre-padding
    # above. Same purpose: lets the trim editor extend past the original
    # ingest cut. 7.5s mirrors the pre-padding so the editor's slider feels
    # symmetric around the chapter (15s total widen window — chapter ± 7.5s).
    clip_source_post_seconds: float = 7.5

    # ------------------------------------------------------------------
    # Scheduler (PR 6+)
    # ------------------------------------------------------------------
    # SCHEDULER_ENABLED turns the source jobs on/off: YouTube source sync,
    # download cleanup and the Discord raid reminders. Serve-only prod sets it
    # false so it never re-syncs sources. The WoW price refresh has its own
    # switch below, so prices keep refreshing with it off. The scheduler runs
    # only in the ``scheduler`` service (app/workers/scheduler_worker.py);
    # if it fails to boot, that container exits and the deploy fails.
    scheduler_enabled: bool = True
    # Interval in hours between full source sync passes.
    # Each pass iterates all active sources sequentially.
    source_sync_interval_hours: int = 6
    # Hours between WoW Forever auction-house price refreshes (also runs once
    # at boot). Blizzard snapshots the houses about hourly; a refresh reads
    # every house (~30 requests, ~100 MB), so every 3h keeps prices fresh
    # without hammering the API (its limit is 36,000 requests an hour).
    wow_price_refresh_interval_hours: int = 3
    # WOW_PRICE_REFRESH_ENABLED — independent of SCHEDULER_ENABLED: the public
    # GET /wow/prices is empty without it. Tests and offline dev can turn it off.
    # When on, BLIZZARD_CLIENT_ID + BLIZZARD_CLIENT_SECRET are required in
    # production (boot guard); in dev a missing pair fails each refresh with a
    # WARNING and leaves the stored prices alone.
    wow_price_refresh_enabled: bool = True
    # Blizzard Game Data API client credentials (develop.battle.net → API
    # Access), for the auction-house prices. Secrets: never log them.
    blizzard_client_id: str = ""
    blizzard_client_secret: str = ""
    # WOW_SERVER_STATUS_RECORDING_ENABLED — independent of SCHEDULER_ENABLED: the
    # server status history (GET /wow/server-status/history) is filled by a
    # 5-minute read-only call to Blizzard's public status page. Serve-only prod
    # keeps it on; tests and offline dev can turn it off. The 90-day purge of
    # the history runs either way.
    wow_server_status_recording_enabled: bool = True


settings = Settings()
