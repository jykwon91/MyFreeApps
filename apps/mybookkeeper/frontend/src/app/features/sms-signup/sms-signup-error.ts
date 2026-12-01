import { extractErrorMessage } from "@platform/ui";
import { httpStatus } from "@platform/core/utils/httpStatus";
import { SMS_SIGNUP_MESSAGES } from "./sms-signup-messages";

const TOO_MANY_REQUESTS = 429;
const SERVER_ERROR = 500;

/**
 * What the sign-up page says when a send fails. The server's own words for a
 * refusal it explains (a bad number, a captcha, an out-of-date page); plain
 * words for no answer, the network limit and a server fault.
 */
export function describeSmsSignupError(error: unknown): string {
  const status = httpStatus(error);
  if (status === undefined || status >= SERVER_ERROR) return SMS_SIGNUP_MESSAGES.couldNotSend;
  if (status === TOO_MANY_REQUESTS) return SMS_SIGNUP_MESSAGES.tooMany;
  return extractErrorMessage(error);
}
