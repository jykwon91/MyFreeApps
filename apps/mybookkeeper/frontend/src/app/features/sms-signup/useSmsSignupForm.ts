import { useCallback, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useTurnstileToken } from "@platform/ui";
import type { TurnstileWidgetBindings } from "@platform/ui";
import { useSubmitSmsSignupMutation } from "@mybookkeeper/api-client/store/smsConsentsApi";
import { SMS_CONSENT_VERSION } from "@mybookkeeper/api-client/constants/smsConsent";
import type { SmsSignupFieldErrors } from "@/shared/types/sms/sms-signup-field-errors";
import type { SmsSignupFormState } from "@/shared/types/sms/sms-signup-form-state";
import type { SmsSignupOutcome } from "@/shared/types/sms/sms-signup-outcome";
import { describeSmsSignupError } from "./sms-signup-error";
import { SMS_SIGNUP_MESSAGES } from "./sms-signup-messages";
import { validateSmsSignup } from "./sms-signup-validation";

const INITIAL_FORM: SmsSignupFormState = { fullName: "", mobilePhone: "", consent: false };

export interface SmsSignupFormController {
  form: SmsSignupFormState;
  update: <K extends keyof SmsSignupFormState>(key: K, value: SmsSignupFormState[K]) => void;
  visibleErrors: SmsSignupFieldErrors;
  captchaError: string;
  submitError: string;
  isSubmitting: boolean;
  turnstileRequired: boolean;
  turnstileWidgetProps: TurnstileWidgetBindings;
  outcome: SmsSignupOutcome | null;
  handleSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
}

export function useSmsSignupForm(): SmsSignupFormController {
  const [form, setForm] = useState<SmsSignupFormState>(INITIAL_FORM);
  const [attempted, setAttempted] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [outcome, setOutcome] = useState<SmsSignupOutcome | null>(null);
  const turnstile = useTurnstileToken();
  const [submitSignup, { isLoading }] = useSubmitSmsSignupMutation();

  const errors = useMemo(() => validateSmsSignup(form), [form]);
  const visibleErrors = attempted ? errors : {};
  const captchaError = attempted && !turnstile.isReady ? SMS_SIGNUP_MESSAGES.captchaRequired : "";

  const update = useCallback(<K extends keyof SmsSignupFormState>(key: K, value: SmsSignupFormState[K]) => {
    setForm((previous) => ({ ...previous, [key]: value }));
  }, []);

  const handleSubmit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setAttempted(true);
      setSubmitError("");
      if (Object.keys(validateSmsSignup(form)).length > 0 || !turnstile.isReady) return;

      try {
        await submitSignup({
          body: {
            full_name: form.fullName.trim(),
            mobile_phone: form.mobilePhone.trim(),
            consent: form.consent,
            consent_version: SMS_CONSENT_VERSION,
          },
          turnstileToken: turnstile.token,
        }).unwrap();
        setOutcome({ consented: form.consent });
      } catch (error) {
        turnstile.reset();
        setSubmitError(describeSmsSignupError(error));
      }
    },
    [form, submitSignup, turnstile],
  );

  return {
    form,
    update,
    visibleErrors,
    captchaError,
    submitError,
    isSubmitting: isLoading,
    turnstileRequired: turnstile.required,
    turnstileWidgetProps: turnstile.widgetProps,
    outcome,
    handleSubmit,
  };
}
