// The 429 detail of POST /signed-leases/{id}/email-tenant and of /extend with
// email_tenant, past the per-lease or per-user allowance
// (backend app/core/lease_email_limit_constants.py).
export const LEASE_EMAIL_RATE_LIMITED_DETAIL = "lease_email_rate_limited";

export const LEASE_EMAIL_TOO_MANY = "That's a lot of lease emails in the last hour. Try again later.";
export const LEASE_EXTEND_EMAIL_TOO_MANY =
  "That's a lot of lease emails in the last hour, so nothing was changed. Extend without emailing, or try again later.";
