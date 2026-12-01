/** One submission of the public text sign-up page, as the texting account sees it. */
export interface SmsConsent {
  id: string;
  signup_name: string;
  /** E.164, e.g. "+17135550100". */
  signup_phone: string;
  consented: boolean;
  consent_version: string;
  created_at: string;
}
