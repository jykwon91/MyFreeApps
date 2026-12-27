"""Setting the start date of a lease that has none.

Imports used to take no start date, so older leases have none. The host can fill it in, once:
a start already set is never changed here, because it decides which lease explains a payment.
"""
import datetime as _dt

from app.models.leases.signed_lease import SignedLease
from app.services.leases._lease_helpers import InvalidLeaseStartError


def check_start_fill_in(lease: SignedLease, starts_on: _dt.date) -> None:
    if lease.starts_on is not None:
        raise InvalidLeaseStartError("This lease already has a start date, so it can't be changed here.")
    if lease.ends_on is not None and lease.ends_on < starts_on:
        raise InvalidLeaseStartError("The start date can't be after the lease's end date.")
