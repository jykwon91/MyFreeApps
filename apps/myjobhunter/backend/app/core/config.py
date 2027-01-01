"""MyJobHunter application settings.

Inherits all common platform fields (database, auth, CORS, lockout, HIBP,
Turnstile, email, MinIO, Sentry, logging) from
platform_shared.core.settings.BaseAppSettings. Only MJH-specific fields
(Tavily research API, TOTP branding, login throttle, resume upload
limits) live here.
"""

from typing import Literal

from pydantic import Field, model_validator

from platform_shared.core.settings import BaseAppSettings

from app.core.ai_quota_constants import (
    AI_MAX_CALL_WEIGHT,
    COUNTER_COLUMN_MAX,
    MICRO_USD_PER_USD,
)


class Settings(BaseAppSettings):
    # ------------------------------------------------------------------
    # MJH-specific overrides of base defaults
    # ------------------------------------------------------------------
    jwt_lifetime_seconds: int = 1800  # 30 min — stricter than MBK's 24h
    frontend_url: str = "http://localhost:5174"
    cors_origins: list[str] = ["http://localhost:5175"]
    minio_bucket: str = "myjobhunter-files"
    email_from_name: str = "MyJobHunter"

    # ------------------------------------------------------------------
    # MJH AI integrations (optional in Phase 1; required in later phases)
    # ------------------------------------------------------------------
    tavily_api_key: str = ""

    # JSearch (RapidAPI / Google Jobs aggregator) — wraps LinkedIn /
    # Indeed / Glassdoor / ZipRecruiter / Dice into one structured JSON
    # endpoint. Used by the discovery worker (Phase 4+). Empty in dev;
    # required in production for the discovery feature to fetch.
    jsearch_api_key: str = ""

    # /discover scoring budget (Phase C). The per-user daily cap is the
    # smaller of these two values. ``discovery_daily_budget_usd`` is the
    # default operator-friendly cap ($0.80 is 20 scored postings at the
    # $0.04 each one reserves, one full default batch of ``discovery_score_top_n``); ``..._hard_cap`` is the absolute ceiling no
    # per-profile override may exceed. Both are counted in micro-dollars in an
    # int4 counter, so each stops at the same $2000 as the global ceiling; a
    # value that is negative, NaN or infinite stops the app at boot.
    discovery_daily_budget_usd: float = Field(default=0.80, ge=0, le=2000, allow_inf_nan=False)
    discovery_daily_budget_usd_hard_cap: float = Field(default=2.00, gt=0, le=2000, allow_inf_nan=False)

    # Who may use AI features (every Claude-backed route and background job).
    # Fails closed: ``superusers`` until the app is fully tested. ``off`` switches
    # AI off for everyone, ``everyone`` opens it to every signed-in user. An
    # unknown value stops the app at boot.
    ai_features_mode: Literal["off", "superusers", "everyone"] = "superusers"

    # Interactive AI daily quota (every user-triggered Claude route). Durable,
    # shared across workers, resets at 00:00 UTC. The per-user cap is counted in
    # call units (weights in app/core/ai_quota_constants.py); the global ceiling is
    # charged ESTIMATED spend up front (units x ai_estimated_cost_usd_per_unit) and also
    # refuses new calls once today's REAL Claude cost plus the estimate would pass it.
    # Global ceiling 0 is the hard stop: it switches off every Claude call, interactive,
    # worker retries, preparation and scheduled discovery scoring (``ai_spend_allowed``).
    # Both it and ``ai_features_mode`` are read once at startup: a change needs the api
    # and worker containers recreated. Discovery scoring is charged to the same ceiling.
    # The default per-user cap (150 units, $7.50 estimated) stays well under the default $25 ceiling, so
    # a few users cannot use it all up.
    ai_user_daily_units: int = Field(default=150, ge=AI_MAX_CALL_WEIGHT, le=1_000_000)
    ai_global_daily_spend_usd: float = Field(default=25.0, ge=0, le=2000)
    # The part of the global ceiling only superusers may spend: everyone else, interactive and
    # discovery alike, stops at ceiling minus this, so users filling the ceiling can't lock the
    # operator out of AI for the day. Superusers draw on the whole ceiling.
    ai_superuser_reserved_daily_spend_usd: float = Field(default=5.0, ge=0, le=2000, allow_inf_nan=False)
    ai_estimated_cost_usd_per_unit: float = Field(default=0.05, ge=0.000001, le=10)

    # /discover scoring top-N (PR 4b). After the cosine-similarity
    # prefilter ranks unscored postings by relevance to the user's
    # profile embedding, only the top N are sent to Anthropic per
    # scoring pass. 20 is a sweet spot: ~25x cost reduction at 500
    # postings/day while keeping a deep-enough cut that the operator
    # rarely runs out of fresh high-relevance scored rows. Tune up if
    # the budget headroom is available and the operator wants more
    # scored rows per pass; tune down if Anthropic latency dominates.
    discovery_score_top_n: int = Field(default=20, ge=1, le=1000)

    # /discover refresh rate-limit (per user). JSearch is paid; cap how
    # often an operator can hit /refresh in a window to bound runaway
    # cost from a stuck retry loop or a leaked credential. Defaults
    # mirror the previous hardcoded values in api/discover.py.
    discovery_refresh_rate_limit_threshold: int = 30
    discovery_refresh_rate_limit_window_seconds: int = 300

    # Number of JSearch pages to retrieve per saved-search fetch cycle.
    # JSearch charges 1 RapidAPI request per page; each page returns ~10
    # postings. At the default of 5 pages (~50 postings per fetch), one
    # operator with 5 saved searches fetching once per day uses ~750
    # req/month — well within the Pro tier ($9.99/mo, 10k req/mo).
    # Floor: 1 (minimum useful fetch). Ceiling: 20 (hard cost guard;
    # 20 pages × 10 searches × 2 fetches/day = 4k req/month, still
    # within Pro). Tune down if you want to conserve budget; tune up if
    # you want deeper result diversity.
    discovery_jsearch_pages_per_fetch: int = Field(default=5, ge=1, le=20)

    # A JSearch fetch is a slice of a ranked search, so a posting missing from
    # it isn't gone. One with no declared close date expires after this many
    # days without any fetch returning it, unless the user saved or promoted it.
    discovery_max_unseen_days: int = Field(default=30, ge=1)

    # ------------------------------------------------------------------
    # Google OAuth (Gmail integration — Phase 3)
    # ------------------------------------------------------------------
    google_client_id: str = ""
    google_client_secret: str = ""

    # ------------------------------------------------------------------
    # Per-IP login throttle (PR C3 — wires platform_shared.core.rate_limit)
    # ------------------------------------------------------------------
    login_rate_limit_threshold: int = 10
    login_rate_limit_window_seconds: int = 300

    # ------------------------------------------------------------------
    # TOTP enrollment branding (PR C5) — baked into the otpauth:// URI.
    # Ship-once-forever constants; changing them orphans existing
    # user enrollments.
    # ------------------------------------------------------------------
    totp_label: str = "MyJobHunter"
    totp_issuer: str = "MyJobHunter"

    # ------------------------------------------------------------------
    # Upload limits — generous for legitimate PDF/DOCX resumes and
    # documents, bounded to prevent storage abuse.
    # ------------------------------------------------------------------
    max_resume_upload_bytes: int = 25 * 1024 * 1024  # 25 MB
    max_document_upload_bytes: int = 25 * 1024 * 1024  # 25 MB

    @model_validator(mode="after")
    def _global_ceiling_admits_the_largest_call(self) -> "Settings":
        """A ceiling above 0 must fit the most expensive call, and the counter's int column must hold it.

        The shared counter column is a 32-bit int, and its guard computes ``count + amount`` before
        comparing with the cap, so the cap plus one largest call must stay inside the column.
        """
        largest = AI_MAX_CALL_WEIGHT * self.ai_estimated_cost_usd_per_unit
        ceiling_micro = round(self.ai_global_daily_spend_usd * MICRO_USD_PER_USD)
        largest_micro = AI_MAX_CALL_WEIGHT * round(self.ai_estimated_cost_usd_per_unit * MICRO_USD_PER_USD)
        if ceiling_micro + largest_micro > COUNTER_COLUMN_MAX:
            raise ValueError(
                "AI_GLOBAL_DAILY_SPEND_USD plus the estimated cost of the largest single call "
                f"({largest:.2f}) does not fit the daily counter column: lower the ceiling or "
                "AI_ESTIMATED_COST_USD_PER_UNIT.",
            )
        if 0 < self.ai_global_daily_spend_usd < largest:
            raise ValueError(
                f"AI_GLOBAL_DAILY_SPEND_USD ({self.ai_global_daily_spend_usd}) is below the estimated cost of "
                f"the largest single AI call ({largest:.2f}): use 0 to switch interactive AI off, or at least "
                f"{largest:.2f}.",
            )
        shared = self.ai_global_daily_spend_usd - self.ai_superuser_reserved_daily_spend_usd
        if self.ai_global_daily_spend_usd > 0 and shared < largest:
            raise ValueError(
                f"AI_GLOBAL_DAILY_SPEND_USD ({self.ai_global_daily_spend_usd}) minus "
                f"AI_SUPERUSER_RESERVED_DAILY_SPEND_USD ({self.ai_superuser_reserved_daily_spend_usd}) leaves "
                f"{shared:.2f} for ordinary users, below the largest single AI call ({largest:.2f}): lower the "
                "reserve or raise the ceiling.",
            )
        return self


settings = Settings()
