import type { SmsConsentSource } from "./sms-consent-source";

/** One text sign-up or STOP/START reply, as the texting account sees it. */
export interface SmsConsent {
  id: string;
  source: SmsConsentSource;
  /** The name typed on the sign-up page; null for a text reply. */
  signup_name: string | null;
  /** E.164, e.g. "+17135550100". */
  signup_phone: string;
  consented: boolean;
  /** The sign-up page's wording version; null for a text reply. */
  consent_version: string | null;
  created_at: string;
}
