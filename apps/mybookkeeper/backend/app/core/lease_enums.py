"""Canonical string values for the Lease Templates domain (Phase 1).

Per project convention (RENTALS_PLAN.md §4.1 / applicant_enums.py): status /
category columns use ``String(N)`` plus a ``CheckConstraint``, never
``SQLAlchemy Enum``. These tuples are the single source of truth — referenced
from both the SQLAlchemy model ``CheckConstraint``s and the Alembic migration
DDL.

Note: the new ``signed_leases`` table is intentionally separate from the
pre-existing ``leases`` table (financial record under
``app/models/properties/lease.py``). See PR description for the naming
rationale.
"""
from platform_shared.core.sql_in_list import sql_in_list


# Lease lifecycle states. ``draft`` = values being filled in;
# ``generated`` = template substitutions rendered to MinIO; ``sent`` = lease
# delivered to the tenant for signature; ``signed`` = signed PDF uploaded;
# ``active`` = lease in effect; ``ended`` = past contract_end; ``terminated``
# = ended early.
SIGNED_LEASE_STATUSES: tuple[str, ...] = (
    "draft",
    "generated",
    "sent",
    "signed",
    "active",
    "ended",
    "terminated",
)

# Leases the tenant has signed. A ``draft`` is still being filled in and a
# ``generated`` or ``sent`` lease has not come back signed, so none of those
# says anything about where the tenant lives or for how long; a draft renewal
# the host abandoned must not move a tenancy.
LEASE_EXECUTED_STATUSES: tuple[str, ...] = ("signed", "active", "ended", "terminated")

# The only states in which a lease's generated documents may be re-rendered.
# From ``sent`` onward the rendered originals are the record of what the
# tenant was given to sign, so they are never replaced. A ``generated`` lease
# that has already been emailed to the tenant is locked too.
LEASE_DOCUMENT_RERENDER_STATUSES: tuple[str, ...] = ("draft", "generated")

# Attachment kinds that are the legal record of a locked lease. A locked file of
# these kinds is neither deleted nor relabelled, and on a locked lease nothing
# can be relabelled into them (a new one can only be uploaded, as a signed copy).
LEASE_RECORD_ATTACHMENT_KINDS: tuple[str, ...] = ("rendered_original", "signed_lease")

# How the Leases list groups those states. A lease being prepared is in neither.
LEASE_STATUS_GROUPS: dict[str, tuple[str, ...]] = {
    "current": ("signed", "active"),
    "ended": ("ended", "terminated"),
}

# Executed leases still running: the Leases list's "current" group. ``ended`` /
# ``terminated`` leases are over even when their ``ends_on`` was never captured
# (ending one only stamps ``ended_at``).
LEASE_RUNNING_STATUSES: tuple[str, ...] = LEASE_STATUS_GROUPS["current"]
LEASE_ENDED_STATUSES: tuple[str, ...] = LEASE_STATUS_GROUPS["ended"]

# Allowed input types for placeholder spec.
LEASE_PLACEHOLDER_INPUT_TYPES: tuple[str, ...] = (
    "text",
    "email",
    "phone",
    "date",
    "number",
    "computed",
    "signature",
)

# Categorises a signed lease attachment for grouping in the UI.
LEASE_ATTACHMENT_KINDS: tuple[str, ...] = (
    "rendered_original",
    "signed_lease",
    "signed_addendum",
    "move_in_inspection",
    "move_out_inspection",
    "insurance_proof",
    "amendment",
    "notice",
    "rent_receipt",
    "other",
)

# How the signed_lease record was created.
# 'generated' = created from a lease template (Phase 1 flow).
# 'imported'  = uploaded externally-signed PDFs with no template involved.
LEASE_KINDS: tuple[str, ...] = ("generated", "imported")


SIGNED_LEASE_STATUSES_SQL = sql_in_list(SIGNED_LEASE_STATUSES)
LEASE_PLACEHOLDER_INPUT_TYPES_SQL = sql_in_list(LEASE_PLACEHOLDER_INPUT_TYPES)
LEASE_ATTACHMENT_KINDS_SQL = sql_in_list(LEASE_ATTACHMENT_KINDS)
LEASE_KINDS_SQL = sql_in_list(LEASE_KINDS)
