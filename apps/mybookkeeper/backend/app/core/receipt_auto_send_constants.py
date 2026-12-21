"""Tunables for sending rent receipts automatically."""
import datetime as _dt

# A receipt queued longer ago than this is left for the host to send by hand: if Gmail
# has been down for weeks, a receipt for last month's rent should not appear in a
# tenant's inbox unannounced.
AUTO_SEND_MAX_AGE = _dt.timedelta(days=30)

# Receipts one scheduler tick retries; the rest wait for the next tick.
AUTO_SEND_SWEEP_BATCH_SIZE = 200
