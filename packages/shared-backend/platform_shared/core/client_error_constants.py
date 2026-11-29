"""Limits for the error reports phones and websites send to ``POST /errors``.

The length caps, tag keys, platforms and kinds are repeated in
``packages/shared-mobile/src/constants/errorReporting.ts``, which cuts a report
down to them before sending: a report over a cap is refused, not trimmed.
``tests/test_client_error_constants_parity.py`` fails when the two disagree.
"""
from __future__ import annotations

from typing import Final

CLIENT_ERROR_MESSAGE_MAX_LENGTH: Final = 1000
CLIENT_ERROR_STACK_MAX_LENGTH: Final = 8000
CLIENT_ERROR_SCREEN_MAX_LENGTH: Final = 200
CLIENT_ERROR_APP_VERSION_MAX_LENGTH: Final = 32
CLIENT_ERROR_CODE_MAX_LENGTH: Final = 64
CLIENT_ERROR_TAG_VALUE_MAX_LENGTH: Final = 100

# A machine code such as Turnstile's "300030" or "session_store_failed".
CLIENT_ERROR_CODE_PATTERN: Final = r"^[A-Za-z0-9_.:-]+$"
# "1.4.2", "2026.11.3+45", "1.0.0-beta.2".
CLIENT_ERROR_APP_VERSION_PATTERN: Final = r"^[0-9A-Za-z.+_-]+$"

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

# Per signed-in user. A crash loop on launch sends one per launch.
CLIENT_ERROR_USER_MAX_PER_HOUR: Final = 60
# Per client IP when signed out (sign-up, forgot password). Lower: anyone can
# send these, and many phones can share a carrier IP.
CLIENT_ERROR_ANONYMOUS_MAX_PER_HOUR: Final = 20
# Every report one API worker accepts, signed in or not. Bounds how fast the
# table can grow however many IPs or accounts a sender uses.
CLIENT_ERROR_GLOBAL_MAX_PER_HOUR: Final = 600
CLIENT_ERROR_RATE_WINDOW_SECONDS: Final = 3600

CLIENT_ERROR_LOGGER_NAME: Final = "platform_shared.client_errors"
