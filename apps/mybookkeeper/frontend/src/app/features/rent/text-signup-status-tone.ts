import type { BadgeTone } from "@platform/ui";
import type { TextSignupStatus } from "@mybookkeeper/api-client/types/sms/text-signup-status";

export const TEXT_SIGNUP_STATUS_TONE: Record<TextSignupStatus, BadgeTone> = {
  signed_up: "success",
  declined: "warning",
  not_yet: "neutral",
};
