import type { LoginResult } from "@platform/ui";

export const SIGN_IN_STATUS = {
  OK: "ok",
  TOTP_REQUIRED: "totp_required",
} as const satisfies Record<string, LoginResult["status"]>;
