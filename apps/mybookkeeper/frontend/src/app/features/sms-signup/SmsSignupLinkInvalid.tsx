import { SMS_SIGNUP_LINK_INVALID_MESSAGE } from "@mybookkeeper/api-client/constants/textSignupLink";
import { SMS_SIGNUP_MESSAGES } from "./sms-signup-messages";

/** An unknown, expired or used link: no form, so no answer is saved without a tenant. */
export default function SmsSignupLinkInvalid() {
  return (
    <div role="alert" className="text-center space-y-3" data-testid="sms-signup-link-invalid">
      <h2 className="text-xl font-semibold">{SMS_SIGNUP_MESSAGES.linkInvalidHeading}</h2>
      <p className="text-sm text-muted-foreground">{SMS_SIGNUP_LINK_INVALID_MESSAGE}</p>
    </div>
  );
}
