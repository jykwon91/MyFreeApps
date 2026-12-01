import type { SmsSignupFieldErrors } from "@/shared/types/sms/sms-signup-field-errors";
import type { SmsSignupFormState } from "@/shared/types/sms/sms-signup-form-state";
import { toUsMobileE164 } from "@/shared/utils/us-mobile-number";
import { SMS_SIGNUP_MESSAGES } from "./sms-signup-messages";

export function validateSmsSignup(form: SmsSignupFormState): SmsSignupFieldErrors {
  const errors: SmsSignupFieldErrors = {};
  if (!form.fullName.trim()) errors.fullName = SMS_SIGNUP_MESSAGES.nameRequired;
  if (!form.mobilePhone.trim()) errors.mobilePhone = SMS_SIGNUP_MESSAGES.phoneRequired;
  else if (!toUsMobileE164(form.mobilePhone)) errors.mobilePhone = SMS_SIGNUP_MESSAGES.phoneInvalid;
  return errors;
}
