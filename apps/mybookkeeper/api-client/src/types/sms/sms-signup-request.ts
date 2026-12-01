/** The body of the public text sign-up form. The server stores its own copy of the words for `consent_version`. */
export interface SmsSignupRequest {
  full_name: string;
  mobile_phone: string;
  consent: boolean;
  consent_version: string;
}
