/** The body of a tenant's answer through their own sign-up link: the open form's, without the name. */
export interface SmsSignupLinkRequest {
  mobile_phone: string;
  consent: boolean;
  consent_version: string;
}
