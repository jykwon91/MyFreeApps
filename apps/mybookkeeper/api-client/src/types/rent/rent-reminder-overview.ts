import type { RentReminderPlan } from "./rent-reminder-plan";
import type { RentReminderSmsStatus } from "./rent-reminder-sms-status";
import type { TextSignupStatus } from "../sms/text-signup-status";

/** Everything the Rent reminders card needs on first load. */
export interface RentReminderOverview {
  plan: RentReminderPlan | null;
  sms: RentReminderSmsStatus;
  tenant_has_email: boolean;
  tenant_has_phone: boolean;
  /** Whether the newest text sign-up for the tenant's number said yes. Always false when the plan's owner may not text. */
  tenant_signed_up_for_texts: boolean;
  /** The newest answer about the tenant, through their own sign-up link or for their number. Always `not_yet` when the plan's owner may not text. */
  text_signup: TextSignupStatus;
}
