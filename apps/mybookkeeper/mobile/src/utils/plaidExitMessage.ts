import type { LinkError } from "react-native-plaid-link-sdk";
import { BANK_CONNECTION_MESSAGES as MESSAGES, PLAID_LINK_ERROR_CODES as CODES, PLAID_LINK_ERROR_TYPES as TYPES } from "../constants/bankConnections";

const SIGN_IN_REFUSED: ReadonlySet<string> = new Set(CODES.signInRefused);
const BANK_UNAVAILABLE: ReadonlySet<string> = new Set(CODES.bankUnavailable);

/**
 * What to tell the person when Plaid Link closed on an error. "Try again" is said only where trying
 * again can work; a code the app doesn't know gets Plaid's own words for it, or a plain sentence.
 */
export function plaidExitMessage(error: LinkError): string {
  const code: string = error.errorCode;
  const type: string = error.errorType;
  if (code === CODES.invalidLinkToken) return MESSAGES.linkRefused;
  if (code === CODES.itemLocked) return MESSAGES.bankLocked;
  if (code === CODES.noAccounts) return MESSAGES.noAccounts;
  if (SIGN_IN_REFUSED.has(code)) return MESSAGES.signInRefused;
  if (code === CODES.signInUnfinished) return MESSAGES.signInUnfinished;
  if (BANK_UNAVAILABLE.has(code)) return MESSAGES.bankUnavailable;
  if (type === TYPES.rateLimit) return MESSAGES.tooManyTries;
  if (type === TYPES.api) return MESSAGES.serviceTrouble;
  return error.displayMessage?.trim() || MESSAGES.linkStopped;
}
