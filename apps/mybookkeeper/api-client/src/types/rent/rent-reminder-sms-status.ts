/** Whether this server can send texts, whether the plan's owner may send them, from which Twilio number, and where tenants sign up. */
export interface RentReminderSmsStatus {
  available: boolean;
  /** Whether the plan's owner (the caller, before there's a plan) may send texts. The server decides. */
  allowed: boolean;
  from_number: string | null;
  /** The public page where a tenant's number agrees to texts. A text only goes to a number whose newest sign-up there said yes. */
  signup_url: string;
}
