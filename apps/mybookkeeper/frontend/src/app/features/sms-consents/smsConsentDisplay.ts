import {
  SMS_CONSENT_CHOICE_LABELS,
  SMS_CONSENT_SOURCE_LABELS,
  SMS_CONSENT_TEXT_REPLY_SUBTITLE,
} from "@mybookkeeper/api-client/constants/smsConsentLabels";
import type { SmsConsent } from "@mybookkeeper/api-client/types/sms/sms-consent";
import type { BadgeColor } from "@/shared/components/ui/Badge";
import type { SmsConsentDisplay } from "@/shared/types/sms/sms-consent-display";
import { formatUsMobile } from "@/shared/utils/us-mobile-number";

const CHOICE_COLORS: Record<"yes" | "no", BadgeColor> = { yes: "green", no: "gray" };

/**
 * A sign-up answer shows the wording version, and the name if one was typed; a STOP
 * or START texted back has only the number, so it says it came by text.
 */
export function smsConsentDisplay(consent: SmsConsent): SmsConsentDisplay {
  const phone = formatUsMobile(consent.signup_phone);
  const choice = consent.consented ? "yes" : "no";
  const badge = {
    badgeLabel: SMS_CONSENT_CHOICE_LABELS[consent.source][choice],
    badgeColor: CHOICE_COLORS[choice],
  };
  const source = SMS_CONSENT_SOURCE_LABELS[consent.source];
  if (consent.source === "text_reply") {
    return { ...badge, title: phone, subtitle: SMS_CONSENT_TEXT_REPLY_SUBTITLE, origin: source };
  }
  return {
    ...badge,
    // An answer through a tenant's own sign-up link has no typed name.
    title: consent.signup_name ?? phone,
    subtitle: phone,
    origin: `${source} · wording version ${consent.consent_version}`,
  };
}
