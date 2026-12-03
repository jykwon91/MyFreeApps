/** A tenant's new text sign-up link, from POST /rent-reminders/tenants/{id}/signup-link. */
export interface SmsSignupLink {
  url: string;
  /** ISO 8601. */
  expires_at: string;
}
