import type { ApiError } from "@platform/core/types/api-error";

const CAPTCHA_REFUSAL_STATUS = 400;
const CAPTCHA_TOKEN_REQUIRED = "Captcha token required";
const CAPTCHA_CODE_PREFIX = "captcha_";

/**
 * Whether ``POST /sessions`` refused because of the Turnstile token (missing, expired or failed),
 * which a fresh check fixes. A captcha service outage (503) isn't one: no new check helps.
 */
export function isCaptchaRefusal(error: unknown): boolean {
  const { status, data } = error as Partial<ApiError>;
  if (status !== CAPTCHA_REFUSAL_STATUS || typeof data !== "object" || data === null) return false;
  const { detail } = data as { detail?: unknown };
  return typeof detail === "string" && (detail === CAPTCHA_TOKEN_REQUIRED || detail.startsWith(CAPTCHA_CODE_PREFIX));
}
