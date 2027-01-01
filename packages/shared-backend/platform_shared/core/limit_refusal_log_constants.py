"""How often a signed-out route's rate-limit refusals are logged."""
from typing import Final

# Signed-out routes (and provider webhooks, whose limiter runs before the signature check) can be
# hit by a caller staying over budget, which would log (and, at WARNING, report to Sentry) once per
# request. The first refusal per route and budget is logged at once; later ones are counted and
# summed up in the next line after this many seconds.
LIMIT_REFUSAL_LOG_INTERVAL_SECONDS: Final = 15 * 60
