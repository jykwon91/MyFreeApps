"""Limits for the error reports phones and websites send to ``POST /errors``.

The length caps, patterns, tag keys, platforms and kinds are repeated in
``packages/shared-core/src/constants/clientErrors.ts``, which the phone and the
website cut a report down to before sending: a report over a cap is refused.
``tests/test_client_error_constants_parity.py`` fails when the two disagree.

The caps count characters in the request and UTF-8 bytes in what is stored:
scrubbing can lengthen a field ("a@b.co" becomes "***@b.co"), so every field is
cut to its cap in bytes after scrubbing. A value of N bytes is never more than N
characters, so it always fits its ``VARCHAR(N)`` column.
"""
from __future__ import annotations

from typing import Final

CLIENT_ERROR_MESSAGE_MAX_LENGTH: Final = 1000
# A stack is the biggest field. 4 KB keeps the top frames, which are the useful ones.
CLIENT_ERROR_STACK_MAX_LENGTH: Final = 4000
CLIENT_ERROR_SCREEN_MAX_LENGTH: Final = 200
CLIENT_ERROR_APP_VERSION_MAX_LENGTH: Final = 32
CLIENT_ERROR_CODE_MAX_LENGTH: Final = 64
CLIENT_ERROR_TAG_VALUE_MAX_LENGTH: Final = 100

# A machine code such as Turnstile's "300030" or "session_store_failed".
CLIENT_ERROR_CODE_PATTERN: Final = r"^[A-Za-z0-9_.:-]+$"
# "1.4.2", "2026.11.3+45", "1.0.0-beta.2".
CLIENT_ERROR_APP_VERSION_PATTERN: Final = r"^[0-9A-Za-z.+_-]+$"
# A route pattern, never the address itself: "/invite/:token" on the website,
# "/invite/[token]" on the phone. An address can carry a token or an id.
# Pydantic's regex engine needs the "[" in the class escaped; JavaScript's doesn't.
CLIENT_ERROR_SCREEN_PATTERN: Final = r"^/[A-Za-z0-9/_.:*+\[\]-]*$"

# The only tag keys a report may carry. A fixed list keeps arbitrary client
# data (and whatever PII it holds) out of the table.
CLIENT_ERROR_TAG_KEYS: Final = frozenset({
    "provider",
    "operation",
    "component",
    "os_version",
    "device",
    "build",
})

CLIENT_ERROR_PLATFORMS: Final = ("ios", "android", "web")
CLIENT_ERROR_KINDS: Final = ("fatal", "uncaught", "unhandled_rejection", "handled")

# Column widths for the two enum columns, sized to the longest value.
CLIENT_ERROR_PLATFORM_COLUMN_LENGTH: Final = 10
CLIENT_ERROR_KIND_COLUMN_LENGTH: Final = 20

# Reports are diagnostics for the current releases. Thirty days covers a
# release's rollout and the investigation after it, and bounds both the table
# and how long the user text a stack can carry is kept.
CLIENT_ERROR_RETENTION_DAYS: Final = 30

# The two per-sender limits below are counted in each API worker's memory
# (``ClientErrorLimits``), and the apps run ``uvicorn --workers 2``. A request
# goes to whichever worker takes it, so a sender gets up to this many an hour
# from each worker: up to twice as many in all. The app-wide hourly caps further
# down are counted in the table, so those hold across workers.
# Per signed-in user. A crash loop on launch sends one per launch.
CLIENT_ERROR_USER_MAX_PER_HOUR: Final = 60
# Per client network when signed out (sign-up, forgot password): the IPv4
# address, or the IPv6 /64 one phone or home gets (``client_network_key``).
# Lower: anyone can send these, and many phones can share a carrier IP.
# Per uvicorn worker, like every in-process limit: a client can get up to
# API_UVICORN_WORKERS times this.
CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR: Final = 20
# Shared by every /64 in one IPv6 /48 when signed out (``client_wide_network_key``).
# A /48 holds 65,536 /64s (a /56, 256), so without it one site could fill the
# signed-out cap alone. Per uvicorn worker, so a /48 can get API_UVICORN_WORKERS
# times this, which must stay under CLIENT_ERROR_SIGNED_OUT_MAX_PER_HOUR (2 x 60
# = 120 of 200). An IPv4 client is never refused by it: its address is both
# keys, and it gets the lower budget. Accepted: carrier subscribers sharing a /48
# share this too (see CLIENT_NETWORK_WIDE_BUDGET_MULTIPLIER's note).
CLIENT_ERROR_ANONYMOUS_WIDE_MAX_PER_HOUR: Final = 60
# The edge's cap on a ``POST /api/errors`` body (Caddy size syntax, decimal). A
# report at every cap, each character sent as a six-byte JSON escape, is under 40 KB.
CLIENT_ERROR_BODY_MAX_SIZE: Final = "64KB"
CLIENT_ERROR_RATE_WINDOW_SECONDS: Final = 3600

# Every report the app stores in the last hour, counted in the table so the cap
# holds across workers and restarts. Signed in and signed out have their own
# budgets, so a flood of signed-out reports can't crowd out real users'.
CLIENT_ERROR_SIGNED_IN_MAX_PER_HOUR: Final = 600
# Above API_UVICORN_WORKERS x CLIENT_ERROR_ANONYMOUS_WIDE_MAX_PER_HOUR (the most
# one IPv6 /48 can send across every worker), so no one /48 can use it all.
CLIENT_ERROR_SIGNED_OUT_MAX_PER_HOUR: Final = 200
# At most this many signed-out reports are kept, a ring buffer: at the ceiling,
# a new one first deletes the oldest signed-out reports (never signed-in ones)
# to make room. However long a flood lasts, the signed-out rows stay this few
# (each row is at most about 6 KB), and the ceiling never switches signed-out
# reporting off; the signed-out hourly cap above still can, for the rest of its
# hour. Reports stored at the same moment can each pass the count before any of
# them commits, so the table can overshoot by up to one row per concurrent
# request: about 30 (2 workers x 15 pooled database connections,
# ``platform_shared.db.session``). The next report takes the overshoot back.
# Reaching the ceiling logs a warning, once an hour per worker.
CLIENT_ERROR_SIGNED_OUT_ROW_CEILING: Final = 20_000

# Old reports are deleted this many at a time, so no delete holds many row
# locks or runs long. One batch of expired reports per stored report, plus, at
# the signed-out ceiling, at most one batch of the oldest signed-out ones; at
# startup, up to CLIENT_ERROR_STARTUP_PRUNE_MAX_BATCHES batches.
CLIENT_ERROR_PRUNE_BATCH_SIZE: Final = 200
CLIENT_ERROR_STARTUP_PRUNE_MAX_BATCHES: Final = 50

# What each app's data export leaves out of a report, and why. A user's own
# reports are exported; the stack is the app's code, not theirs.
CLIENT_ERROR_EXPORT_EXCLUDED_COLUMNS: Final[dict[str, str]] = {
    "stack": (
        "Code locations inside the app's own build, for its developers; the report's "
        "message, screen and code say what went wrong."
    ),
}

# Logs one line per stored report, with ids only (no report text). Sentry
# ignores it (``observability.init_sentry``): every report is already stored,
# and Sentry's free plan counts each event.
CLIENT_ERROR_LOGGER_NAME: Final = "platform_shared.client_errors"
