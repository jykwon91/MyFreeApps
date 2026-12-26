import { tryAgainIn } from "../utils/tryAgainIn";

// The 429 detail code of POST /signed-leases/{id}/email-tenant and of /extend with
// email_tenant, past the per-lease or per-user allowance
// (backend app/core/lease_email_limit_constants.py).
export const LEASE_EMAIL_RATE_LIMITED_CODE = "lease_email_rate_limited";

export function leaseEmailTooMany(retryAfterSeconds: number | null): string {
  return `That's a lot of lease emails in the last hour. ${tryAgainIn(retryAfterSeconds)}`;
}

// email-tenant sends only the lease itself, not an addendum, so extending without the email
// leaves the host to get the addendum to the tenant some other way.
export function leaseExtendEmailTooMany(retryAfterSeconds: number | null): string {
  return (
    `That's a lot of lease emails in the last hour, so nothing was changed. ${tryAgainIn(retryAfterSeconds)} ` +
    "Or extend without emailing and send the addendum to the tenant yourself."
  );
}

// The automatic email on a lease's first generate is skipped past the per-user allowance (the response then
// carries the wait): say so after the usual "made it" text. No wait means the email went out as before.
export function leaseMadeText(madeText: string, emailSkippedRetryAfterSeconds: number | null | undefined): string {
  if (emailSkippedRetryAfterSeconds == null) return madeText;
  return `${madeText} The email was not sent: limit reached. ${tryAgainIn(emailSkippedRetryAfterSeconds)}`;
}
