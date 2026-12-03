import { useCallback } from "react";
import { useSubmitLinkedSmsSignupMutation } from "@mybookkeeper/api-client/store/smsConsentsApi";
import { SMS_CONSENT_VERSION } from "@mybookkeeper/api-client/constants/smsConsent";
import type { SmsSignupFormState } from "@/shared/types/sms/sms-signup-form-state";
import { useSmsSignupFormState } from "./useSmsSignupFormState";
import type { SmsSignupFormController } from "./useSmsSignupFormState";

/** A tenant's own sign-up link: the number and the choice. The link says whose answer it is. */
export function useLinkedSmsSignupForm(token: string): SmsSignupFormController {
  const [submitLinked, { isLoading }] = useSubmitLinkedSmsSignupMutation();

  const send = useCallback(
    async (form: SmsSignupFormState, turnstileToken: string) => {
      await submitLinked({
        token,
        body: {
          mobile_phone: form.mobilePhone.trim(),
          consent: form.consent,
          consent_version: SMS_CONSENT_VERSION,
        },
        turnstileToken,
      }).unwrap();
    },
    [submitLinked, token],
  );

  return useSmsSignupFormState({ askName: false, isSubmitting: isLoading, send });
}
