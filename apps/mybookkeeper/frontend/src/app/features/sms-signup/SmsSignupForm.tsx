import { useId } from "react";
import { FieldFeedback, fieldFeedbackAria, LoadingButton, TurnstileWidget } from "@platform/ui";
import {
  SMS_SIGNUP_NAME_MAX_LENGTH,
  SMS_SIGNUP_PHONE_INPUT_MAX_LENGTH,
} from "@mybookkeeper/api-client/constants/smsConsent";
import type { SmsSignupFormController } from "./useSmsSignupFormState";
import SmsConsentCheckbox from "./SmsConsentCheckbox";

const INPUT_CLASS =
  "w-full min-h-[44px] border rounded-md px-3 py-2 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary";

export interface SmsSignupFormProps {
  controller: SmsSignupFormController;
}

export default function SmsSignupForm({ controller }: SmsSignupFormProps) {
  const uid = useId();
  const { form, update, visibleErrors } = controller;
  const nameFeedback = { id: `${uid}-name`, error: visibleErrors.fullName };
  const phoneFeedback = { id: `${uid}-phone`, error: visibleErrors.mobilePhone };

  return (
    <form onSubmit={controller.handleSubmit} noValidate className="space-y-4" data-testid="sms-signup-form">
      {controller.askName ? (
        <div>
          <label htmlFor={nameFeedback.id} className="block text-sm font-medium mb-1">Your name</label>
          <input
            id={nameFeedback.id}
            type="text"
            autoComplete="name"
            value={form.fullName}
            onChange={(event) => update("fullName", event.target.value)}
            maxLength={SMS_SIGNUP_NAME_MAX_LENGTH}
            className={INPUT_CLASS}
            {...fieldFeedbackAria(nameFeedback)}
          />
          <FieldFeedback {...nameFeedback} />
        </div>
      ) : null}
      <div>
        <label htmlFor={phoneFeedback.id} className="block text-sm font-medium mb-1">Mobile number</label>
        <input
          id={phoneFeedback.id}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="(713) 555-0100"
          value={form.mobilePhone}
          onChange={(event) => update("mobilePhone", event.target.value)}
          maxLength={SMS_SIGNUP_PHONE_INPUT_MAX_LENGTH}
          className={INPUT_CLASS}
          {...fieldFeedbackAria(phoneFeedback)}
        />
        <FieldFeedback {...phoneFeedback} />
      </div>
      <SmsConsentCheckbox checked={form.consent} onChange={(checked) => update("consent", checked)} />
      {controller.turnstileRequired ? (
        <div>
          <TurnstileWidget {...controller.turnstileWidgetProps} />
          {controller.captchaError ? (
            <p role="alert" className="text-destructive text-sm mt-1">{controller.captchaError}</p>
          ) : null}
        </div>
      ) : null}
      {controller.submitError ? (
        <p role="alert" className="text-destructive text-sm" data-testid="sms-signup-error">
          {controller.submitError}
        </p>
      ) : null}
      <LoadingButton
        type="submit"
        isLoading={controller.isSubmitting}
        loadingText="Sending..."
        className="w-full min-h-[44px]"
        disabled={controller.isSubmitting}
      >
        Send
      </LoadingButton>
    </form>
  );
}
