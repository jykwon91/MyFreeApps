"""Timing of raid notification delivery (raid_notification_delivery and its repo).

A retry of a send whose result is unknown must reach Discord while the
nonce still dedupes it.  Worst cases, measured from the first attempt T:

* crash or failed bookkeeping after the send: the claim is free at
  T + SEND_LEASE (30 s) and the next tick takes it by T + 90 s;
* a timeout: the call fails at T + REST_TIMEOUT_S (8 s), the retry is due at
  T + 38 s and a tick takes it by T + 98 s.

Plus SWEEP_ALLOWANCE for the sweeps a run does before claiming, that is
T + 113 s at worst: 7 s inside the 2-minute window.  A second timeout on that
retry closes the row as ``delivery_unknown``.
``test_the_retry_fits_inside_the_nonce_window`` checks this sum.

NONCE_DEDUPE_WINDOW is an assumption: Discord documents ``enforce_nonce`` only
as "checked for uniqueness in the past few minutes", and the length has not
been probed against the real API.
"""
from datetime import timedelta
from typing import Final

NONCE_DEDUPE_WINDOW: Final = timedelta(minutes=2)

# How long a claim with a send in flight (``send_started_at`` set) is held.
SEND_LEASE: Final = timedelta(seconds=30)

# Retry delay after a send whose result is unknown (a timeout).
IN_DOUBT_RETRY_DELAY: Final = timedelta(seconds=30)

# Time a run may spend in its sweeps before it claims the retried row.
SWEEP_ALLOWANCE: Final = timedelta(seconds=15)
