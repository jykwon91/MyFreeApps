"""Constants for the guest welcome-manual domain.

Field bounds are mirrored by the Pydantic schemas; keeping them here gives the
service-layer seed and the schema validation a single source of truth.
"""

WELCOME_MANUAL_TITLE_MAX_LEN = 200
WELCOME_MANUAL_SECTION_TITLE_MAX_LEN = 200
WELCOME_MANUAL_IMAGE_CAPTION_MAX_LEN = 500
# Guest recipient display name (welcome_manual_sends.recipient_name) — bounded
# to fit the encrypted String(255) column with room for the Fernet ciphertext.
WELCOME_MANUAL_RECIPIENT_NAME_MAX_LEN = 200

# Object-key prefix for welcome-manual section images. Combined with the org id
# for tenant isolation: ``{org_id}/welcome-manuals`` → keys land under
# ``{org_id}/welcome-manuals/{uuid}/{filename}`` in the bucket.
WELCOME_MANUAL_STORAGE_DOMAIN = "welcome-manuals"

# Upper bound on sections per manual — a guard against a client expanding a
# single manual into an unbounded number of rows. 50 is far above any real
# welcome guide (Wi-Fi, trash, laundry, parking, check-out, house rules…).
WELCOME_MANUAL_MAX_SECTIONS = 50
TOO_MANY_SECTIONS_MESSAGE = "A manual can have at most {max} sections"

# Section fields (label + value pairs, e.g. "Network name" / "Password").
# Bounds mirrored by the Pydantic schemas. ``WELCOME_MANUAL_MAX_FIELDS`` guards
# a single section against unbounded field rows.
WELCOME_MANUAL_MAX_FIELDS = 20
WELCOME_MANUAL_FIELD_LABEL_MAX_LEN = 100
WELCOME_MANUAL_FIELD_VALUE_MAX_LEN = 500
TOO_MANY_FIELDS_MESSAGE = "A section can have at most {max} fields"
NEW_FIELD_DEFAULT_LABEL = "New field"

# Photos per section. Guards a section against unbounded image rows (and the
# bucket against unbounded objects); enforced on upload and on reorder.
WELCOME_MANUAL_MAX_SECTION_IMAGES = 20
TOO_MANY_IMAGES_MESSAGE = "A section can have at most {max} photos"

# Rooms. A manual can be split into rooms when one property is rented by the
# room — the shared sections (Wi-Fi, trash day, house rules) are written once
# and every room's guide includes them, while a room-scoped section (which
# room is yours, its key, its bathroom) reaches only that room's guest.
# ``room_id IS NULL`` on a section means "shared across all rooms".
WELCOME_MANUAL_MAX_ROOMS = 20
WELCOME_MANUAL_ROOM_NAME_MAX_LEN = 120
NEW_ROOM_DEFAULT_NAME = "New room"

# Outcome statuses for a welcome-manual email send (welcome_manual_sends.status).
# Stored as String(20) + CheckConstraint (never SQLAlchemy Enum, per the schema
# convention). ``sent`` = SMTP accepted; ``failed`` = SMTP rejected/errored;
# ``skipped`` = preconditions unmet (e.g. SMTP not configured on this deploy).
WELCOME_MANUAL_SEND_STATUSES: tuple[str, ...] = ("sent", "failed", "skipped")
WELCOME_MANUAL_SEND_STATUSES_SQL = (
    "(" + ", ".join(f"'{s}'" for s in WELCOME_MANUAL_SEND_STATUSES) + ")"
)

# Stub sections seeded into a new manual when the host opts in
# (``seed_default_sections=True`` on create). Titles only — the host fills in
# the body and adds photos. Ordered the way a host would walk a guest through
# arrival and departure.
DEFAULT_WELCOME_MANUAL_SECTIONS: tuple[str, ...] = (
    "Wi-Fi",
    "Parking",
    "Trash & Recycling",
    "Laundry",
    "Check-out",
)

# Stub fields seeded into a default section when the manual is created with
# ``seed_default_sections=True``. Keyed by the section title; each value is an
# ordered tuple of field labels (values start empty for the host to fill in).
DEFAULT_WELCOME_MANUAL_SECTION_FIELDS: dict[str, tuple[str, ...]] = {
    "Wi-Fi": ("Network name", "Password"),
}

# Restaurant "places" (a guest dining directory) attached directly to a
# manual — no section parent. Bounds mirrored by the Pydantic schemas.
# ``WELCOME_MANUAL_MAX_PLACES`` guards a single manual against unbounded rows.
WELCOME_MANUAL_MAX_PLACES = 200
PLACE_NAME_MAX_LEN = 150
PLACE_CUISINE_MAX_LEN = 50
PLACE_NOTE_MAX_LEN = 500
PLACE_MAP_URL_MAX_LEN = 2048
WELCOME_MANUAL_PRICE_TIERS: tuple[str, ...] = ("$", "$$", "$$$")

# Public PIN-protected share link. ``SHARE_TOKEN_BYTES`` is the
# ``secrets.token_urlsafe`` input size (not the resulting string length —
# base64 expands it by ~4/3). ``SHARE_PIN_LENGTH`` is the length of a new
# numeric PIN (1,000,000 values) gating ALL guest-visible manual content
# (Wi-Fi, check-in, etc.). PINs set before it rose from 4 keep working.
#
# Two limits on wrong PINs, both persisted (see ``welcome_manual_share_service``):
#   * Per (manual, client network): after ``SHARE_UNLOCK_MAX_ATTEMPTS`` wrong
#     PINs the network (IPv4 address or IPv6 /64) is locked out of that manual
#     for ``SHARE_UNLOCK_LOCKOUT_WINDOW_SECONDS``. A network whose last miss is
#     older than the window starts again from zero. This is what a guest who
#     mistypes meets, and it never locks out anyone else.
#   * Per manual, for the life of the PIN: once ``SHARE_FREEZE_AFTER_FAILURES``
#     wrong PINs (``SHARE_FREEZE_AFTER_FAILURES_SHORT_PIN`` for a PIN shorter
#     than ``SHARE_PIN_LENGTH``) have been made from every network together, the
#     share is frozen (``share_frozen_at``) and every unlock is refused until
#     the host makes a new link. The price is that anyone holding the link can
#     pause the guide by guessing; the host is shown the pause and emailed, and
#     a new link ends it.
# A network that gets in takes back its misses since its last success, however
# old and whether or not they locked it out, but at most ``SHARE_FORGIVE_CAP``
# per success (many guests can share one address, a carrier NAT or a hotel, and
# a real guest's success must not refund much of an attacker's guessing from the
# same address), and at most ``SHARE_FORGIVE_BUDGET`` over the life of the PIN
# (``SHARE_FORGIVE_BUDGET_SHORT_PIN`` for a short one), counted in
# ``welcome_manuals.forgiven_unlock_count``, so a guesser sharing an address
# with a guest who keeps coming back can't farm refunds. Every wrong PIN either
# still counts toward the freeze or was refunded, so the wrong PINs any number
# of networks can make against one PIN are at most the freeze cap plus the
# budget: 200 of 1,000,000 six-digit PINs (1 in 5,000), and 50 of the 10,000
# four-digit PINs still in use (1 in 200).
SHARE_TOKEN_BYTES = 24
SHARE_PIN_LENGTH = 6
SHARE_UNLOCK_MAX_ATTEMPTS = 5
SHARE_UNLOCK_LOCKOUT_WINDOW_SECONDS = 900
SHARE_FREEZE_AFTER_FAILURES = 100
SHARE_FREEZE_AFTER_FAILURES_SHORT_PIN = 25
SHARE_FORGIVE_CAP = 10
SHARE_FORGIVE_BUDGET = SHARE_FREEZE_AFTER_FAILURES
SHARE_FORGIVE_BUDGET_SHORT_PIN = SHARE_FREEZE_AFTER_FAILURES_SHORT_PIN
# What a guest may submit as a PIN: digits only, so the constant-time compare
# (which rejects non-ASCII text) only ever sees ASCII, and no longer than the
# guest form allows.
SHARE_UNLOCK_PIN_PATTERN = r"^[0-9]{1,12}$"
# Hex characters of a network's keyed hash a lockout warning may show: enough to
# tell repeat offenders apart, too few to be worth anything to a reader.
SHARE_UNLOCK_LOG_NETWORK_PREFIX_LEN = 8

# Emailing a manual sends mail from the platform's own sending domain, with a PDF
# attached, to any address the caller types. Two limits bound that: a short
# per-user allowance, and a per-organization daily cap so several accounts
# in one workspace cannot add up to a relay.
WELCOME_MANUAL_EMAIL_USER_MAX_PER_HOUR = 20
WELCOME_MANUAL_EMAIL_USER_WINDOW_SECONDS = 3600
WELCOME_MANUAL_EMAIL_ORG_MAX_PER_DAY = 100
WELCOME_MANUAL_EMAIL_ORG_WINDOW_SECONDS = 86400
