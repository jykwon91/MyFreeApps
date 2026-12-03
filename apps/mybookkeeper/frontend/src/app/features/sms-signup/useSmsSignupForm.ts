import { useCallback } from "react";
import { useSubmitSmsSignupMutation } from "@mybookkeeper/api-client/store/smsConsentsApi";
import { SMS_CONSENT_VERSION } from "@mybookkeeper/api-client/constants/smsConsent";
import type { SmsSignupFormState } from "@/shared/types/sms/sms-signup-form-state";
import { useSmsSignupFormState } from "./useSmsSignupFormState";
import type { SmsSignupFormController } from "./useSmsSignupFormState";

/** The open sign-up page: a name, a number and the choice. */
export function useSmsSignupForm(): SmsSignupFormController {
  const [submitSignup, { isLoading }] = useSubmitSmsSignupMutation();

  const send = useCallback(
    async (form: SmsSignupFormState, turnstileToken: string) => {
      await submitSignup({
        body: {
          full_name: form.fullName.trim(),
          mobile_phone: form.mobilePhone.trim(),
          consent: form.consent,
          consent_version: SMS_CONSENT_VERSION,
        },
        turnstileToken,
      }).unwrap();
    },
    [submitSignup],
  );

  return useSmsSignupFormState({ askName: true, isSubmitting: isLoading, send });
}
