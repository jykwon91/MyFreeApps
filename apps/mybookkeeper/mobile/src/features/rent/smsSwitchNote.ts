import { SMS_NOT_ALLOWED_NOTE } from "@mybookkeeper/api-client/constants/rentReminderLabels";
import type { RentReminderOverview } from "@mybookkeeper/api-client/types/rent/rent-reminder-overview";
import { needsTextSignup } from "@mybookkeeper/api-client/utils/needsTextSignup";
import { textSignupNote } from "@mybookkeeper/api-client/utils/textSignupNote";
import { REMINDER_SETUP_MESSAGES, smsFrom } from "../../constants/rentReminderSetup";

/** The note under the text switch: why texts can't be on, or where they come from and whether the tenant can get them. */
export function smsSwitchNote(
  overview: Pick<RentReminderOverview, "sms" | "tenant_has_phone" | "tenant_signed_up_for_texts">,
): string {
  if (!overview.sms.available) return REMINDER_SETUP_MESSAGES.smsUnavailable;
  if (!overview.sms.allowed) return SMS_NOT_ALLOWED_NOTE;
  const from = smsFrom(overview.sms.from_number);
  if (!overview.tenant_has_phone) return `${from} ${REMINDER_SETUP_MESSAGES.noPhone}`;
  if (needsTextSignup(overview)) return `${from} ${textSignupNote(overview.sms.signup_url)}`;
  return from;
}
