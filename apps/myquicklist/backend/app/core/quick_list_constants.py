"""Size limits and paging for lists and entries."""
from typing import Final

LIST_NAME_MAX_LENGTH: Final = 80
LIST_DESCRIPTION_MAX_LENGTH: Final = 500
# Every list is in each categorizer prompt; this keeps the prompt (and its cost) bounded.
MAX_LISTS_PER_USER: Final = 50

# Long enough for a pasted software-engineering fix; a capture is a note, not a document.
ENTRY_TEXT_MAX_LENGTH: Final = 10_000

SEARCH_QUERY_MAX_LENGTH: Final = 200

# A request that names no page size gets this many entries.
DEFAULT_ENTRY_PAGE_SIZE: Final = 50
MAX_ENTRY_PAGE_SIZE: Final = 200

# A cursor ``GET /entries`` hands out is about 100 characters; longer is never one of ours.
MAX_ENTRY_CURSOR_LENGTH: Final = 200

# Per-user budgets (the user is signed in; keyed by user id, not network).
# Capture is generous: a phone that was offline all day syncs everything at once.
CAPTURE_ATTEMPTS_PER_USER: Final = 600
CAPTURE_WINDOW_SECONDS: Final = 3600
# Adding or editing a list.
LIST_WRITE_ATTEMPTS_PER_USER: Final = 60
LIST_WRITE_WINDOW_SECONDS: Final = 3600
# Editing, moving or deleting entries.
ENTRY_WRITE_ATTEMPTS_PER_USER: Final = 600
ENTRY_WRITE_WINDOW_SECONDS: Final = 3600
# Reading lists and entries (each entry listing may also start a retry sweep).
READ_ATTEMPTS_PER_USER: Final = 1200
READ_WINDOW_SECONDS: Final = 3600
# New text on an entry starts a paid re-sort; charged on every PATCH that sends text.
TEXT_EDIT_ATTEMPTS_PER_USER: Final = 120
TEXT_EDIT_WINDOW_SECONDS: Final = 3600
# A manual "sort this again" is a paid Claude call.
MANUAL_CATEGORIZE_ATTEMPTS_PER_USER: Final = 60
MANUAL_CATEGORIZE_WINDOW_SECONDS: Final = 3600
