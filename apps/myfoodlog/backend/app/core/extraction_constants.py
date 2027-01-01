"""Tuning for the Claude Haiku call that reads dishes out of a spoken restaurant review."""
from typing import Final

# Pinned explicitly: the model id is part of the prompt-cache key and of the behaviour.
EXTRACTION_MODEL: Final = "claude-haiku-5-5"

# 20 dishes at about 40 tokens each, the notes and the wrapper fit well inside this.
EXTRACTION_MAX_TOKENS: Final = 1_500
EXTRACTION_TIMEOUT_SECONDS: Final = 20.0
# The most a call may sleep on the shared Anthropic throttle before giving up (the phone retries).
EXTRACTION_MAX_WAIT_SECONDS: Final = 10.0

# The reply is cut to these before it goes anywhere: more than the prompt asks for is the model misbehaving.
EXTRACTED_MAX_DISHES: Final = 20
EXTRACTED_NOTES_MAX_LENGTH: Final = 1_000
