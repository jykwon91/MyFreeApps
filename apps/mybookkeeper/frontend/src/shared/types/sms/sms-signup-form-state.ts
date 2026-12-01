export interface SmsSignupFormState {
  fullName: string;
  mobilePhone: string;
  /** Unchecked until the tenant ticks it. Optional: a no is sent and stored too. */
  consent: boolean;
}
