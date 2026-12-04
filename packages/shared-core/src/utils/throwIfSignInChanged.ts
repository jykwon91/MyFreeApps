import { CanceledError } from "axios";
import { SIGN_IN_CHANGED_MESSAGE } from "../constants/sessionRefresh";

/**
 * Cancels a request that was started signed in, if that account has since signed out or been replaced:
 * it mustn't go out as someone else's, or as nobody's. One started signed out is nobody's already.
 */
export function throwIfSignInChanged(startedAs: string | null | undefined, signedInNow: string | null | undefined): void {
  if (startedAs && signedInNow !== startedAs) throw new CanceledError(SIGN_IN_CHANGED_MESSAGE);
}
