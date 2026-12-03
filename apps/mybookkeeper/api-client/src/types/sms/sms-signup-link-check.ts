/** GET /sms-consents/public/{token}: only whether the link still works. An unusable link is a 404. */
export interface SmsSignupLinkCheck {
  status: "valid";
}
