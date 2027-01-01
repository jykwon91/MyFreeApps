"""The request-body limit on Discord's interactions webhook."""

# The route's path as the app sees it (Caddy strips the /api prefix).
INTERACTIONS_PATH = "/discord/interactions"
# Discord's payloads are a few KB (a modal with five 4000-character fields is ~20 KB); 256 KiB is
# generous. Enforced by ``app/core/body_size_cap.py`` before the signature check reads the body.
MAX_BODY_BYTES = 256 * 1024
DETAIL_BODY_TOO_LARGE = "Interaction body too large"
