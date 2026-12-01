import { Link } from "react-router-dom";
import {
  SMS_CONSENT_DISCLOSURE,
  SMS_CONSENT_PRIVACY_PATH,
  SMS_CONSENT_TERMS_PATH,
} from "@mybookkeeper/api-client/constants/smsConsent";

export interface SmsConsentDisclosureProps {
  id?: string;
}

/** The words stored with each sign-up (SMS_CONSENT_DISCLOSURE), then the Privacy Policy and Terms links. */
export default function SmsConsentDisclosure({ id }: SmsConsentDisclosureProps) {
  return (
    <div id={id} className="space-y-1 text-sm text-muted-foreground leading-snug" data-testid="sms-consent-disclosure">
      {SMS_CONSENT_DISCLOSURE.map((sentence) => (
        <p key={sentence}>{sentence}</p>
      ))}
      <p>
        <Link to={SMS_CONSENT_PRIVACY_PATH} className="text-primary hover:underline">
          Privacy Policy
        </Link>{" "}
        ·{" "}
        <Link to={SMS_CONSENT_TERMS_PATH} className="text-primary hover:underline">
          Terms of Service
        </Link>
      </p>
    </div>
  );
}
