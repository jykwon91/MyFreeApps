"""Size limits, paging, budgets and media settings for places, visits, dishes and photos."""
from typing import Final

from platform_shared.core.api_worker_constants import API_UVICORN_WORKERS

PLACE_NAME_MAX_LENGTH: Final = 200
PLACE_ADDRESS_MAX_LENGTH: Final = 400
PLACE_CUISINE_MAX_LENGTH: Final = 120
PLACE_PROVIDER_REF_MAX_LENGTH: Final = 64
VISIT_NOTES_MAX_LENGTH: Final = 4_000
LOCAL_TZ_MAX_LENGTH: Final = 64
DISH_NAME_MAX_LENGTH: Final = 200
# A spoken review as text: about 60 seconds of speech is under 1,000 characters, so this is generous.
TRANSCRIPT_MAX_LENGTH: Final = 4_000

SEARCH_QUERY_MAX_LENGTH: Final = 200
DEFAULT_PAGE_SIZE: Final = 50
MAX_PAGE_SIZE: Final = 200
# A cursor is about 100 characters; longer is never one of ours.
MAX_CURSOR_LENGTH: Final = 200

# The OpenStreetMap lookups. Coordinates are rounded to 3 decimals (about 110 m) before they leave the server.
COORDINATE_DECIMALS: Final = 3
DEFAULT_NEARBY_RADIUS_METERS: Final = 150
MIN_NEARBY_RADIUS_METERS: Final = 50
MAX_NEARBY_RADIUS_METERS: Final = 1_000
MAX_LOOKUP_RESULTS: Final = 25
LOOKUP_TIMEOUT_SECONDS: Final = 10.0
# Nominatim's usage policy: at most one request per second for the whole application. The throttle is per
# process and the API runs API_UVICORN_WORKERS of them, so each spaces its own requests that many seconds apart.
NOMINATIM_MIN_INTERVAL_SECONDS: Final = 1.0 * API_UVICORN_WORKERS
# The OSM usage policies ask for an identifying User-Agent: a generic application name, no personal data.
OSM_USER_AGENT: Final = "MyFreeApps-PlaceLookup/1.0 (+https://myfreeapps.org)"
OSM_ATTRIBUTION: Final = "© OpenStreetMap contributors"

# The two OpenStreetMap services.
OVERPASS_URL: Final = "https://overpass-api.de/api/interpreter"
NOMINATIM_URL: Final = "https://nominatim.openstreetmap.org/search"
OVERPASS_EATING_PLACES: Final = "restaurant|cafe|fast_food|bar|pub|food_court|ice_cream|biergarten"
OVERPASS_QUERY_TIMEOUT_SECONDS: Final = 10
# Rounding a coordinate to 3 decimals moves it up to about 80 m, so the query reaches this much further and
# the answer is cut back to the true radius on the server, where the true point is known.
ROUNDING_MARGIN_METERS: Final = 80
EARTH_RADIUS_METERS: Final = 6_371_000
# Half-width in degrees of the box a typed search prefers results inside (about 11 km); others still come back.
NOMINATIM_BIAS_DEGREES: Final = 0.1

# The full-text configuration of the generated tsvector columns (place name, visit notes, dish name) and of the
# search query: English word forms, so "pancake" finds "pancakes".
SEARCH_TEXT_CONFIG: Final = "english"

# A place typed in by the owner is stored with its coordinates rounded to this many decimals (about 11 m).
MANUAL_PLACE_COORDINATE_DECIMALS: Final = 4

# Photos.
MAX_UPLOAD_BYTES: Final = 10 * 1024 * 1024
MEDIA_FULL_MAX_EDGE: Final = 1_600
MEDIA_THUMB_MAX_EDGE: Final = 400
MEDIA_STORED_CONTENT_TYPES: Final = ("image/jpeg", "image/png")
# Largest accepted ``width * height``: a 48 MP phone photo fits (8064 x 6048), the library default of
# 144 MP does not. Decoding costs about 3 bytes a pixel, and the API runs two workers in a 1 GB container.
MAX_UPLOAD_PIXELS: Final = 50_000_000
MEDIA_JPEG_QUALITY: Final = 85
MEDIA_STORAGE_KEY_MAX_LENGTH: Final = 512
MEDIA_URL_TTL_SECONDS: Final = 15 * 60
MEDIA_STORAGE_PREFIX: Final = "food-log"
# A pending row this old never finished uploading.
PENDING_MEDIA_MAX_AGE_HOURS: Final = 24
MEDIA_SWEEP_INTERVAL_SECONDS: Final = 24 * 60 * 60
# Keys looked up per query while the sweep checks which objects some row names.
SWEEP_KEY_LOOKUP_BATCH: Final = 500

# The export zip is streamed as the photos are read. A photo read is bounded by the storage client's own
# timeouts (connect 5 s, 60 s of silence, 3 retries); the export as a whole has this budget, checked before each
# photo, so the zip can run over it by at most one read.
EXPORT_TIMEOUT_SECONDS: Final = 600
# At most this many zip exports run at once in one process: each holds storage threads (8 in all, shared
# with uploads and deletes); another is answered 429 with Retry-After.
EXPORT_MAX_CONCURRENT: Final = 2
EXPORT_RETRY_AFTER_SECONDS: Final = 30
EXPORT_STREAM_CHUNK_BYTES: Final = 1024 * 1024
EXPORT_ATTEMPTS_PER_USER: Final = 6
EXPORT_WINDOW_SECONDS: Final = 3600

# Per-user budgets (signed in; keyed by user id). A phone that was offline all day syncs everything at once.
WRITE_ATTEMPTS_PER_USER: Final = 600
WRITE_WINDOW_SECONDS: Final = 3600
READ_ATTEMPTS_PER_USER: Final = 1_200
READ_WINDOW_SECONDS: Final = 3600
# Each lookup may reach OpenStreetMap, so it has a budget of its own on top of the daily cap.
LOOKUP_ATTEMPTS_PER_USER: Final = 60
LOOKUP_WINDOW_SECONDS: Final = 600
UPLOAD_ATTEMPTS_PER_USER: Final = 120
UPLOAD_WINDOW_SECONDS: Final = 3600
# Each dish extraction is a Claude call, so it has a budget of its own on top of the daily cap.
EXTRACT_ATTEMPTS_PER_USER: Final = 20
EXTRACT_WINDOW_SECONDS: Final = 600
