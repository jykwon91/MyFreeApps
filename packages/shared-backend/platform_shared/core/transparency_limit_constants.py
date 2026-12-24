"""Per-network budgets for the shared transparency routes (``GET /transparency``, the Ko-fi webhook)."""
from typing import Final

# One read per /support page view (two storage reads on a cache miss), so this only stops a flood.
TRANSPARENCY_READS_PER_NETWORK: Final = 60
TRANSPARENCY_READ_WINDOW_SECONDS: Final = 5 * 60

# Ko-fi sends one webhook per donation, from its own servers, so like the Plaid and
# Twilio webhooks this only stops floods. Checked before the body is read.
KOFI_WEBHOOKS_PER_NETWORK: Final = 120
KOFI_WEBHOOK_WINDOW_SECONDS: Final = 60

# A rejected webhook's message_id and type are logged, cut to this many characters (the caller wrote them).
KOFI_LOGGED_FIELD_MAX_CHARS: Final = 64
