import SmsSignupForm from "@/app/features/sms-signup/SmsSignupForm";
import SmsSignupShell from "@/app/features/sms-signup/SmsSignupShell";
import SmsSignupSuccess from "@/app/features/sms-signup/SmsSignupSuccess";
import { SMS_SIGNUP_MESSAGES } from "@/app/features/sms-signup/sms-signup-messages";
import { useSmsSignupForm } from "@/app/features/sms-signup/useSmsSignupForm";

/** Public: a tenant leaves their name and mobile number and chooses whether to get texts. */
export default function SmsSignup() {
  const controller = useSmsSignupForm();

  return (
    <SmsSignupShell intro={SMS_SIGNUP_MESSAGES.openIntro}>
      {controller.outcome ? (
        <SmsSignupSuccess outcome={controller.outcome} />
      ) : (
        <SmsSignupForm controller={controller} />
      )}
    </SmsSignupShell>
  );
}
