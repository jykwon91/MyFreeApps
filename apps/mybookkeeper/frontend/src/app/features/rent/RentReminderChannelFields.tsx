import type { RentReminderOverview } from "@mybookkeeper/api-client/types/rent/rent-reminder-overview";
import { needsTextSignup } from "@mybookkeeper/api-client/utils/needsTextSignup";
import { isTextSwitchLocked, showsTextSwitch } from "@mybookkeeper/api-client/utils/rentReminderTextSwitch";
import RentReminderTextSignupNote from "./RentReminderTextSignupNote";
import { smsStatusText } from "./rent-reminder-sms-status-text";

export interface RentReminderChannelFieldsProps {
  emailEnabled: boolean;
  smsEnabled: boolean;
  onEmailChange: (enabled: boolean) => void;
  onSmsChange: (enabled: boolean) => void;
  overview: RentReminderOverview;
  hasChannel: boolean;
}

const ROW_CLASS = "flex items-start gap-2 min-h-[44px] text-sm";

/**
 * Email and text toggles. Text is disabled — with the reason shown — when the
 * server has no Twilio setup, rather than letting the host switch on a
 * channel that would only ever fail. For an account that may not send texts
 * it is hidden, or, while a saved plan still has texts on, it can only turn
 * them off. When texts could go but the tenant's number hasn't agreed to them,
 * the sign-up page's address is shown under the switch.
 */
export default function RentReminderChannelFields({
  emailEnabled,
  smsEnabled,
  onEmailChange,
  onSmsChange,
  overview,
  hasChannel,
}: RentReminderChannelFieldsProps) {
  const { sms } = overview;
  const canText = sms.available && sms.allowed;
  return (
    <fieldset className="space-y-1">
      <legend className="block text-sm font-medium mb-1">Send by</legend>

      <label className={ROW_CLASS}>
        <input
          type="checkbox"
          checked={emailEnabled}
          onChange={(e) => onEmailChange(e.target.checked)}
          className="mt-0.5"
          data-testid="rent-reminder-email"
        />
        <span>
          Email
          {overview.tenant_has_email ? null : (
            <span className="block text-xs text-muted-foreground">
              No email on this tenant&apos;s record yet.
            </span>
          )}
        </span>
      </label>

      {showsTextSwitch(overview) ? (
        <label className={ROW_CLASS}>
          <input
            type="checkbox"
            checked={smsEnabled}
            disabled={isTextSwitchLocked(sms, smsEnabled)}
            onChange={(e) => onSmsChange(e.target.checked)}
            className="mt-0.5"
            data-testid="rent-reminder-sms"
          />
          <span>
            Text message
            <span
              className="block text-xs text-muted-foreground"
              data-testid="rent-reminder-sms-status"
            >
              {smsStatusText(sms)}
            </span>
            {canText && !overview.tenant_has_phone ? (
              <span className="block text-xs text-muted-foreground">
                No phone number on this tenant&apos;s record yet.
              </span>
            ) : null}
          </span>
        </label>
      ) : null}
      {needsTextSignup(overview) ? (
        <RentReminderTextSignupNote signupUrl={sms.signup_url} />
      ) : null}

      {hasChannel ? null : (
        <p className="text-xs text-destructive" role="alert">
          Turn on email or text so the reminder has somewhere to go.
        </p>
      )}
    </fieldset>
  );
}
