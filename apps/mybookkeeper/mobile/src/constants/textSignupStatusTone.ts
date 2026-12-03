import type { TextSignupStatus } from "@mybookkeeper/api-client/types/sms/text-signup-status";
import type { ChipTone } from "@platform/mobile";

export const TEXT_SIGNUP_STATUS_TONE: Record<TextSignupStatus, ChipTone> = {
  signed_up: "success",
  declined: "warning",
  not_yet: "neutral",
};
