"""The in-app body cap for ``POST /errors``, the same size as the edge's (Caddy) cap.

Caddy states it as a decimal size string (``"64KB"``); the middleware needs bytes. The cap
holds here too if a request reaches the app without passing the edge.
"""
from platform_shared.api.client_errors_router import CLIENT_ERRORS_PATH
from platform_shared.core.client_error_constants import CLIENT_ERROR_BODY_MAX_SIZE

_KILOBYTE = 1000
_SIZE_SUFFIX = "KB"

if not CLIENT_ERROR_BODY_MAX_SIZE.endswith(_SIZE_SUFFIX):
    raise RuntimeError(f"CLIENT_ERROR_BODY_MAX_SIZE {CLIENT_ERROR_BODY_MAX_SIZE!r} is no longer in KB")

CLIENT_ERRORS_BODY_PATH = CLIENT_ERRORS_PATH
CLIENT_ERRORS_MAX_BODY_BYTES = int(CLIENT_ERROR_BODY_MAX_SIZE.removesuffix(_SIZE_SUFFIX)) * _KILOBYTE
DETAIL_CLIENT_ERROR_BODY_TOO_LARGE = "client_error_body_too_large"
