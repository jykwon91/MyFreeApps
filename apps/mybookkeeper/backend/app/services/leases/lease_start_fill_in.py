"""Setting the start date of a lease that has none.

Imports used to take no start date, so older leases have none. The host can fill it in, once:
a start already set is never changed here, because it decides which lease explains a payment.
"""
import datetime as _dt

from app.core.lease_term_end import effective_end
from app.models.leases.signed_lease import SignedLease
from app.services.leases._lease_helpers import InvalidLeaseStartError


def check_start_fill_in(lease: SignedLease, starts_on: _dt.date) -> None:
    if lease.status == "draft":
        # A draft's dates come from its values, and the next edit of them would overwrite this one.
        raise InvalidLeaseStartError("A draft's start date comes from its move-in date, so set it there.")
    if lease.starts_on is not None:
        raise InvalidLeaseStartError("This lease already has a start date, so it can't be changed here.")
    # The day the term stops: an ended or terminated lease stops holding dates when the host acted.
    end = effective_end(lease)
    if end is not None and end < starts_on:
        raise InvalidLeaseStartError("The start date can't be after the day the lease ends.")
