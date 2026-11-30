import type { WelcomeManualShareDoing } from "../types/WelcomeManualShareDoing";

export const WELCOME_MANUAL_SHARE_DOING = {
  enable: "turn on sharing",
  newCode: "make a new code",
  newLink: "make a new link",
  revoke: "stop sharing",
} as const satisfies Record<string, WelcomeManualShareDoing>;
