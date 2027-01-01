"""How far outside a tenancy a payment may be dated and still be that tenant's rent."""
import datetime as _dt
from typing import Final

# A deposit and the first month's rent are paid before the lease starts.
PRE_START_GRACE_DAYS: Final[int] = 30

# A final or late payment can arrive after the host ends the tenancy.
POST_END_GRACE_DAYS: Final[int] = 45

# Rows per page when loading every tenant of an org for attribution.
ROSTER_PAGE_SIZE: Final[int] = 500

PRE_START_GRACE: Final[_dt.timedelta] = _dt.timedelta(days=PRE_START_GRACE_DAYS)
POST_END_GRACE: Final[_dt.timedelta] = _dt.timedelta(days=POST_END_GRACE_DAYS)
