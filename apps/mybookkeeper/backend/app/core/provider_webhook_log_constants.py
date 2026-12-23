"""How often a provider webhook's rate-limit refusals are logged."""
from typing import Final

# The webhook routes are unauthenticated and the limiter runs before the signature check, so a caller
# staying over budget would log (and, at WARNING, report to Sentry) once per request. The first
# refusal per route and budget is logged at once; later ones are counted and summed up in the next
# line after this many seconds.
PROVIDER_WEBHOOK_REFUSAL_LOG_INTERVAL_SECONDS: Final = 15 * 60
