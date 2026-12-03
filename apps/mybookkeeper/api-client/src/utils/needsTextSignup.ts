import type { RentReminderOverview } from "../types/rent/rent-reminder-overview";

/**
 * Texts could go to this tenant, but their number hasn't agreed to them on the sign-up page, so every text
 * would be held back (`sms_no_consent`). Not said when texts can't go out anyway: no Twilio, an owner who
 * may not text, or no number.
 */
export function needsTextSignup(
  overview: Pick<RentReminderOverview, "sms" | "tenant_has_phone" | "tenant_signed_up_for_texts">,
): boolean {
  const { sms } = overview;
  return sms.available && sms.allowed && overview.tenant_has_phone && !overview.tenant_signed_up_for_texts;
}
