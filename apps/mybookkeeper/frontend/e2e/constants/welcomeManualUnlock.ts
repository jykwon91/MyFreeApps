// Mirrors SHARE_FREEZE_AFTER_FAILURES in backend/app/core/welcome_manual_constants.py:
// wrong six-digit codes, from every network together, that pause a share link.
export const SHARE_FREEZE_AFTER_FAILURES = 100;

// RFC 2544 benchmarking addresses (198.18.0.0/15): never a real guest. Each
// guess comes from its own address, one wrong code apiece, so no network's
// lockout or per-network limit stops the run before the share pauses.
export const GUESSING_NETWORK_PREFIX = "198.18";
