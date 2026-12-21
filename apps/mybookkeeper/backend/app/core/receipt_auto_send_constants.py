"""Tunables for sending rent receipts automatically."""
import datetime as _dt

# A receipt queued longer ago than this is left for the host to send by hand: if Gmail
# has been down for weeks, a receipt for last month's rent should not appear in a
# tenant's inbox unannounced.
AUTO_SEND_MAX_AGE = _dt.timedelta(days=30)

# Receipts one scheduler tick retries; the rest wait for the next tick.
AUTO_SEND_SWEEP_BATCH_SIZE = 200

# How long automatic sending waits after its Nth failed attempt before trying again: attempt N is
# followed by ``AUTO_SEND_RETRY_DELAYS[N - 1]``. Every attempt that claims the receipt takes a receipt
# number, so a receipt Gmail keeps rejecting must not be retried every sweep.
AUTO_SEND_RETRY_DELAYS: tuple[_dt.timedelta, ...] = (
    _dt.timedelta(hours=1),
    _dt.timedelta(hours=2),
    _dt.timedelta(hours=4),
    _dt.timedelta(hours=8),
    _dt.timedelta(hours=16),
)

# The sweep runs hourly, but an attempt is stamped when it claims the receipt, a little after the
# sweep that made it began. Without this, a one-hour delay would miss the next sweep and wait for
# the one after.
AUTO_SEND_SWEEP_SLACK = _dt.timedelta(minutes=10)

# After this many attempts automatic sending gives up; the receipt stays queued for the host to send by hand.
AUTO_SEND_MAX_ATTEMPTS = len(AUTO_SEND_RETRY_DELAYS) + 1
