"""Tuning for the Claude Haiku categorizer that sorts new entries into lists."""
from typing import Final

# Pinned explicitly: the model id is part of the prompt-cache key and of the behaviour.
CATEGORIZER_MODEL: Final = "claude-haiku-5-5"

# Below this the entry stays on its current list (Unsorted for a new note) for the owner to place.
CONFIDENCE_THRESHOLD: Final = 0.6

# The most recent corrections shown to the model as examples.
FEW_SHOT_CORRECTIONS: Final = 20
# Each example's note is cut to this many characters in the prompt.
FEW_SHOT_TEXT_MAX_CHARS: Final = 300
# The note being sorted is cut to this many characters in the prompt.
PROMPT_ENTRY_TEXT_MAX_CHARS: Final = 2000

CATEGORIZER_MAX_TOKENS: Final = 200
CATEGORIZER_TIMEOUT_SECONDS: Final = 20.0
# The most a call may sleep on the shared Anthropic throttle before giving up for a later retry.
CATEGORIZER_MAX_WAIT_SECONDS: Final = 10.0

# Claude calls in flight at once in this process; a phone syncing a day of offline
# notes queues behind these instead of firing every call together.
MAX_CONCURRENT_CALLS: Final = 4

# ``entry.category_error`` is String(64); longer provider codes are cut to fit.
CATEGORY_ERROR_MAX_LENGTH: Final = 64

# Automatic retries stop after this many attempts; a manual retry ignores the cap.
MAX_AUTO_ATTEMPTS: Final = 5
# An attempt older than this is treated as dead (the process stopped mid-call) and may be
# claimed again; it is also the wait between automatic retries of a failed entry.
ATTEMPT_STALE_SECONDS: Final = 120
# Entries one sweep retries, oldest capture first.
RETRY_BATCH_SIZE: Final = 10
