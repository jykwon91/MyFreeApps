import type { ResendStatus } from "@platform/ui";

export const RESEND_STATUS = {
  IDLE: "idle",
  SENDING: "sending",
  SENT: "sent",
  ERROR: "error",
} as const satisfies Record<string, ResendStatus>;
