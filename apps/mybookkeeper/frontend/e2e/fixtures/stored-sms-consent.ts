/** A text sign-up as GET /test/sms-consents returns it. */
export interface StoredSmsConsent {
  id: string;
  signup_name: string;
  signup_phone: string;
  consented: boolean;
  consent_version: string;
  consent_text: string;
  client_ip: string | null;
  user_agent: string | null;
  created_at: string;
}
