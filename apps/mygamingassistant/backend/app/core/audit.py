"""MGA audit listener — thin wrapper over :mod:`platform_shared.core.audit`.

Mirrors MyJobHunter's wrapper pattern. Registers MGA-specific sensitive-field
column names + skip-tables at import time so the shared listener masks PII the
moment it attaches. Re-exports ``current_user_id`` and ``register_audit_listeners``
so the rest of MGA (``app.main`` lifespan + middleware) keeps importing from
the same path.

Phase 1 has no plaintext PII columns — TOTP secrets are already encrypted.
The empty allowlist is reserved for future extension.
"""
from platform_shared.core.audit import (
    current_user_id,
    register_audit_listeners,
    register_sensitive_fields,
    register_skip_fields,
    register_skip_tables,
)

# MGA-specific sensitive-field allowlist. Phase 1: only generic auth secrets
# from the shared User model.
#
# Field names MUST match the SQLAlchemy attribute keys on the actual ORM
# columns — verified at boot by platform_shared.core.audit.verify_sensitive_field_names.
# Misspellings would silently disable masking and leak plaintext into audit_logs.
MGA_SENSITIVE_FIELDS: frozenset[str] = frozenset({
    "hashed_password",
    "totp_secret",
    "totp_recovery_codes",
})

# MGA skip-tables — high-volume / secret-bearing tables we don't audit.
# The WoW feature-request submission + vote tables hold anonymous visitors'
# raw text and IP/browser hashes, which must never be copied into audit_logs.
# client_error_reports holds anonymous phone/browser error text and stacks, and its
# retention prune deletes outside the ORM, so audit rows would outlive the prune.
# wow_sim_baseline / wow_sim_result are computed by the sim runner, not edited by anyone.
# (wow_feature_story IS audited — triage edits keep their before/after.)
MGA_SKIP_TABLES: frozenset[str] = frozenset({
    "auth_events",
    "client_error_reports",
    "refresh_sessions",
    "wow_feature_submission",
    "wow_feature_vote",
    "wow_sim_baseline",
    "wow_sim_result",
})

MGA_SKIP_FIELDS: frozenset[str] = frozenset()


register_sensitive_fields(MGA_SENSITIVE_FIELDS)
register_skip_tables(MGA_SKIP_TABLES)
register_skip_fields(MGA_SKIP_FIELDS)


__all__ = [
    "current_user_id",
    "register_audit_listeners",
    "MGA_SENSITIVE_FIELDS",
    "MGA_SKIP_TABLES",
    "MGA_SKIP_FIELDS",
]
