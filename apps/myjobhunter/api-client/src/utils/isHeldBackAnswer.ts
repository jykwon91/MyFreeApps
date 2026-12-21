import { httpStatus } from "@platform/core/utils/httpStatus";
import { aiRefusalMessage } from "./aiRefusalMessage";

/**
 * True for the error `sessionRefusalError` makes: the action was saved and only the next suggestion was held back.
 * Unlike a failed request, the sheet the action came from is closing, so the reason belongs in a toast.
 */
export function isHeldBackAnswer(error: unknown): boolean {
  return httpStatus(error) === 200 && aiRefusalMessage(error) !== null;
}
