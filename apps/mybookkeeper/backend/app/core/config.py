"""MyBookkeeper application settings.

Inherits all common platform fields (database, auth, CORS, lockout, HIBP,
Turnstile, email, MinIO, Sentry, logging) from
platform_shared.core.settings.BaseAppSettings. Only MBK-specific fields
(Gmail integration, document extraction, cost accounting,
inquiry filters, etc.) live here.
"""

from platform_shared.core.settings import BaseAppSettings
from platform_shared.services.email_backend import EmailBackend

from app.core.plaid_environment import PlaidEnvironment

# The /admin/db key gate's brute-force backstop is the key's entropy, so a set
# key shorter than this is refused at boot (``app/core/admin_key_boot_guard.py``).
ADMIN_API_KEY_MIN_LENGTH = 32


class Settings(BaseAppSettings):
    # ------------------------------------------------------------------
    # MBK-specific overrides of base defaults
    # ------------------------------------------------------------------
    jwt_lifetime_seconds: int = 60 * 60 * 24  # 24 hours
    # A report link from the audited reveal is useless soon after it was asked for.
    applicant_reveal_url_ttl_seconds: int = 300
    frontend_url: str = "http://localhost:5173"
    cors_origins: list[str] = ["http://localhost:5173"]
    minio_bucket: str = "mybookkeeper-files"
    email_from_address: str = "mybookkeeper6@gmail.com"
    email_from_name: str = "MyBookkeeper"
    # MBK historically hardcoded SMTP — opt in by default. Set
    # EMAIL_BACKEND=console to only log sends (local dev, E2E, CI).
    email_backend: EmailBackend = "smtp"
    smtp_host: str = "smtp.gmail.com"

    # ------------------------------------------------------------------
    # Required MBK app keys (no default — must be set in env)
    # ------------------------------------------------------------------
    anthropic_api_key: str
    google_client_id: str
    google_client_secret: str

    # ------------------------------------------------------------------
    # Gmail integration
    # ------------------------------------------------------------------
    oauth_redirect_uri: str = "http://localhost:8000/integrations/gmail/callback"
    gmail_poll_interval_minutes: int = 1440
    # Gmail search filter applied at API-list time. Anything that doesn't
    # match never gets fetched, so the categories here define the full
    # universe MBK can react to:
    #   - Document-extractor patterns (invoice/receipt/billing/etc.)
    #   - Airbnb host payouts (subject:payout)
    #   - Peer-to-peer rent payments (Zelle/Venmo/Cash App/PayPal/Apple Pay)
    #     across multiple banks (Chase, BoA, Wells, Citi, Capital One, etc.)
    #   - Utility "bill is ready / due" notifications (water/electric/gas)
    #     whose amount lives in the email BODY, not an attachment or a
    #     statement-subject (City of Houston Water, AT&T, Constellation,
    #     CenterPoint). These never matched the document-extractor clauses,
    #     so the bills were silently never fetched even though extraction
    #     handles them once discovered.
    gmail_search_query: str = (
        # --- Document-extractor patterns ------------------------------------
        "subject:invoice OR subject:receipt OR subject:payment OR subject:payout OR "
        "subject:billing OR subject:statement OR subject:booking OR subject:report OR "
        "subject:financial OR has:attachment OR "
        # --- Peer-to-peer payment subjects ----------------------------------
        # Platform-named subjects
        "subject:zelle OR subject:venmo OR subject:\"cash app\" OR "
        "subject:cashapp OR subject:paypal OR subject:\"apple pay\" OR "
        # Generic money-movement phrases — catches forwarded subjects too
        # ("Fwd: ..." prefix doesn't break Gmail subject token matching)
        "subject:\"received money\" OR subject:\"sent you money\" OR "
        "subject:\"sent you\" OR subject:\"paid you\" OR "
        "subject:\"you received\" OR subject:\"you got paid\" OR "
        "subject:\"deposit alert\" OR subject:\"transfer received\" OR "
        # --- Peer-to-peer payment senders -----------------------------------
        # Standalone platforms
        "from:zellepay.com OR from:venmo.com OR from:cash.app OR "
        "from:paypal.com OR from:square.com OR "
        # Bank-routed Zelle / deposit alerts (major US issuers)
        "from:no.reply.alerts@chase.com OR from:alerts.chase.com OR "
        "from:ealerts.bankofamerica.com OR from:notify.wellsfargo.com OR "
        "from:notification.capitalone.com OR from:alerts.citibank.com OR "
        "from:usaa.com OR from:alerts.usbank.com OR from:pncalerts.com OR "
        # --- Body-text fallback (catches forwarded P2P notifications) -------
        # ``subject:zelle`` doesn't match "Fwd: You received money with Zelle®"
        # — Gmail's subject tokenizer appears to keep the ® glyph attached
        # to the word, so the token is "Zelle®" not "Zelle". Bare-word and
        # bare-phrase search clauses (no ``subject:`` prefix) cover body +
        # subject + headers, so the phrases below match the *body* of a
        # Chase/Venmo/Cash-App notification email even when the subject
        # tokenizer fails. Phrases are chosen to be specific to payment
        # notifications, NOT marketing copy.
        "\"sent you money with zelle\" OR \"with zelle®\" OR "
        "\"received money with zelle\" OR \"venmo payment received\" OR "
        "\"you received\" OR \"sent you money\" OR "
        # --- Utility bill-ready / due notifications -------------------------
        # Utility providers email a "your bill is ready / your bill is due"
        # notification carrying the amount in the BODY (e.g. City of Houston
        # Water "Total Balance: 61.82", AT&T, Constellation, CenterPoint).
        # They rarely carry invoice/statement/billing in the subject and never
        # an attachment, so NONE of the document-extractor clauses above match
        # and the bills were silently never fetched. The subject phrases are
        # scoped to bill-ready wording — a bare ``subject:bill`` is avoided
        # because it also matches "billing address", marketing, etc. The
        # senders are the known utility notification domains (houstontx.gov +
        # its tmr3.com billing vendor for City of Houston Water, AT&T's
        # att-mail.com edges, constellation.com), so a body/subject phrasing
        # change at the provider still gets the email discovered.
        "subject:\"bill is ready\" OR subject:\"bill is due\" OR "
        "subject:\"bill is now\" OR subject:\"bill is available\" OR "
        "subject:\"water bill\" OR "
        "from:houstontx.gov OR from:emailff.att-mail.com OR "
        "from:emaildl.att-mail.com OR from:tmr3.com OR "
        "from:constellation.com"
    )

    # ------------------------------------------------------------------
    # Document upload / extraction
    # ------------------------------------------------------------------
    max_uploads_per_user_per_day: int = 50
    max_upload_size_bytes: int = 100 * 1024 * 1024  # 100MB (supports zip uploads)
    max_text_chars: int = 20000
    max_email_body_chars: int = 8000
    max_spreadsheet_chars: int = 8000
    claude_timeout_seconds: float = 600.0  # 10 min per extraction call
    email_fetch_timeout_seconds: int = 120
    run_upload_worker: bool = True
    demo_max_uploads_per_day: int = 5
    max_blackout_attachment_size_bytes: int = 25 * 1024 * 1024  # 25 MB
    max_lease_template_file_size_bytes: int = 25 * 1024 * 1024  # 25 MB; the mobile app mirrors this

    # ------------------------------------------------------------------
    # Plaid bank sync. Required outside development and test
    # (``app/core/plaid_boot_guard.py``). OAuth banks (Chase) come back to
    # FRONTEND_URL + /plaid-oauth, which must be registered in the Plaid
    # dashboard as well.
    # ------------------------------------------------------------------
    plaid_env: PlaidEnvironment = "sandbox"
    plaid_client_id: str = ""
    plaid_secret: str = ""

    # ------------------------------------------------------------------
    # Texts go out from the operator's own number, so one account owns
    # texting: the only one that may send rent reminder texts
    # (``rent_reminder_sms_permission``) and see SMS sign-ups
    # (``sms_consent_access``). Empty means nobody can. A string, not a
    # UUID, so an empty env value parses; ``app/core/sms_sender_boot_guard.py``
    # checks it at boot.
    # ------------------------------------------------------------------
    sms_sender_user_id: str = ""

    # ------------------------------------------------------------------
    # Analytics
    # ------------------------------------------------------------------
    posthog_api_key: str = ""

    # ------------------------------------------------------------------
    # Test / admin escape hatches — never set true in production
    # ------------------------------------------------------------------
    allow_test_admin_promotion: bool = False

    # ------------------------------------------------------------------
    # Public inquiry form filters (T0 spam controls)
    # ------------------------------------------------------------------
    inquiry_spam_threshold: int = 30
    # Haiku-class model for the public-inquiry triage call (same id the
    # MyLanguageTutor app configures for its fast calls).
    inquiry_spam_model: str = "claude-haiku-4-5"
    # Short and un-retried: the call sits on an unauthenticated endpoint, and a
    # failure degrades to ``unscored`` rather than blocking the prospect.
    inquiry_spam_timeout_seconds: float = 15.0
    inquiry_block_disposable_email: bool = True
    inquiry_public_rate_limit_max: int = 5
    inquiry_public_rate_limit_window_seconds: int = 3600
    inquiry_min_why_this_room_chars: int = 30

    # ------------------------------------------------------------------
    # Cost accounting + alerts
    # ------------------------------------------------------------------
    cost_alert_recipients: str = ""
    cost_input_rate_per_million: float = 3.0
    cost_output_rate_per_million: float = 15.0
    cost_daily_budget: float = 50.0
    cost_monthly_budget: float = 1000.0
    cost_per_user_daily_alert: float = 10.0

    # ------------------------------------------------------------------
    # App URL (used in email links) + admin API key
    # ------------------------------------------------------------------
    app_url: str = ""
    # Unset leaves the /admin/db gate answering 503; set, it must be at least
    # ADMIN_API_KEY_MIN_LENGTH characters.
    admin_api_key: str = ""


settings = Settings()
