import type { SmsConsentSource } from "@mybookkeeper/api-client/types/sms/sms-consent-source";

/** A text sign-up or STOP/START reply as GET /test/sms-consents(/text-reply) returns it. */
export interface StoredSmsConsent {
  id: string;
  source: SmsConsentSource;
  signup_name: string | null;
  signup_phone: string;
  consented: boolean;
  consent_version: string | null;
  consent_text: string | null;
  provider_message_id: string | null;
  client_ip: string | null;
  user_agent: string | null;
  /** Set when the answer came through a tenant's own sign-up link. */
  applicant_id: string | null;
  created_at: string;
}
