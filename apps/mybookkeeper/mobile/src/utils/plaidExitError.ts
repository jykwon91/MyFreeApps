import type { LinkError, LinkEvent, LinkExit } from "react-native-plaid-link-sdk";
import { PLAID_LINK_EVENT_NAMES } from "../constants/bankConnections";

/** What Link's ERROR event said, kept to name an exit that carries no error of its own. */
export type PlaidErrorEvent = Pick<LinkError, "errorCode" | "errorType" | "errorMessage">;

/** The error in an ERROR event, or null for any other event or one with no code and no type. */
export function plaidErrorOfEvent(event: LinkEvent): PlaidErrorEvent | null {
  const { errorCode, errorType, errorMessage } = event.metadata;
  if (String(event.eventName) !== PLAID_LINK_EVENT_NAMES.error || (!errorCode && !errorType)) return null;
  return { errorCode: errorCode as LinkError["errorCode"], errorType: errorType as LinkError["errorType"], errorMessage: errorMessage ?? "" };
}

/**
 * The error an exit from Link should be reported and worded for, or null when leaving Link was no failure. Both
 * platforms send `{}` when the person backs out, and also when Plaid's own "Something went wrong" page closes; the
 * code of that failure only comes in the ERROR event Link sent just before, so that is what names the exit then.
 */
export function plaidExitError(exit: LinkExit, lastErrorEvent: PlaidErrorEvent | null): LinkError | null {
  const { error } = exit;
  if (error && (error.errorCode || error.errorType)) return error;
  return lastErrorEvent;
}
