"""Constants of the transcript-retention purge (the window and interval are Settings)."""

# Sessions deleted per transaction, so one long delete never holds row locks.
PURGE_BATCH_SIZE = 500
