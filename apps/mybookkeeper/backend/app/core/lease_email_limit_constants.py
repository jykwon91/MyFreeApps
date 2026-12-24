"""How often a lease may be emailed to its tenant (the manual send and an extension's addendum).

Each send is platform mail with the lease files attached, so two limits bound
it: a few sends per lease, which stops a stuck button or script from flooding
one tenant, and a per-user allowance across every lease's manual and addendum
sends. The one automatic send when a lease is first generated is not counted
(it happens once per lease). Each backend worker counts on its own, and a
restart starts the count again.
"""

LEASE_EMAIL_PER_LEASE_MAX_PER_HOUR = 5
LEASE_EMAIL_PER_LEASE_WINDOW_SECONDS = 3600
LEASE_EMAIL_PER_USER_MAX_PER_HOUR = 30
LEASE_EMAIL_PER_USER_WINDOW_SECONDS = 3600

# The 429 detail, so the web and phone apps can name the limit.
LEASE_EMAIL_RATE_LIMITED = "lease_email_rate_limited"
