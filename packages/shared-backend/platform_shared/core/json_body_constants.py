"""Tuning for :mod:`platform_shared.core.json_body_surrogate_middleware`."""
from __future__ import annotations

from typing import Final

# The most JSON a request may carry; more is a 413. JSON is for small documents here
# (uploads are multipart and never read), and the middleware buffers a body before
# the app authenticates it, so this is far below the 16 to 30 MB the edge lets a request carry.
# The largest body with a schema limit is a 200,000-character inquiry message
# (mybookkeeper ``inquiry_message_create_request``): 0.8 MB as UTF-8, 1.2 MB with
# every character escaped as ``\uXXXX``, 2.4 MB with every one an escaped emoji pair.
# Next come a 50,000-character job description (myjobhunter) and a bulk action of 500
# ids (20 KB). Unbounded text and dict fields (guide sections, documents, jd_parsed)
# hold typed or parsed text, far below this. 4 MiB leaves room over the worst case and stays small enough to scan
# in tens of milliseconds.
JSON_BODY_MAX_BYTES: Final = 4 * 1024 * 1024

# A body larger than this is scanned on a worker thread, so a big one doesn't hold up the event loop.
JSON_BODY_THREAD_THRESHOLD_BYTES: Final = 64 * 1024

# What JSON carries a lone surrogate as, and its replacement (U+FFFD). Same length,
# so the Content-Length of a rewritten body stays true.
ESCAPED_REPLACEMENT: Final = rb"\ufffd"
RAW_REPLACEMENT: Final = b"\xef\xbf\xbd"
