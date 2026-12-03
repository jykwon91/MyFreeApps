import { useCallback, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useTurnstileToken } from "@platform/ui";
import type { TurnstileWidgetBindings } from "@platform/ui";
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
  /** False on a tenant's own link, which already says who they are. */
  askName: boolean;
  visibleErrors: SmsSignupFieldErrors;
  captchaError: string;
  submitError: string;
  isSubmitting: boolean;
  turnstileRequired: boolean;
  turnstileWidgetProps: TurnstileWidgetBindings;
  outcome: SmsSignupOutcome | null;
  handleSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
}

export interface SmsSignupSend {
  askName: boolean;
  isSubmitting: boolean;
  /** Sends the checked form; rejects with the request's error. */
  send: (form: SmsSignupFormState, turnstileToken: string) => Promise<void>;
}

/** The text sign-up form's fields, checks, captcha and outcome, whichever request sends it. */
export function useSmsSignupFormState({ askName, isSubmitting, send }: SmsSignupSend): SmsSignupFormController {
  const [form, setForm] = useState<SmsSignupFormState>(INITIAL_FORM);
  const [attempted, setAttempted] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [outcome, setOutcome] = useState<SmsSignupOutcome | null>(null);
  const turnstile = useTurnstileToken();

  const errors = useMemo(() => validateSmsSignup(form, askName), [form, askName]);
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
      if (Object.keys(validateSmsSignup(form, askName)).length > 0 || !turnstile.isReady) return;

      try {
        await send(form, turnstile.token);
        setOutcome({ consented: form.consent });
      } catch (error) {
        turnstile.reset();
        setSubmitError(describeSmsSignupError(error));
      }
    },
    [form, askName, send, turnstile],
  );

  return {
    form,
    update,
    askName,
    visibleErrors,
    captchaError,
    submitError,
    isSubmitting,
    turnstileRequired: turnstile.required,
    turnstileWidgetProps: turnstile.widgetProps,
    outcome,
    handleSubmit,
  };
}
