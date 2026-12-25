import { LINKEDIN_CONNECTION_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInConnectionMessages";
import { clientRefusalMessage } from "@myjobhunter/api-client/utils/clientRefusalMessage";
import { serverDetail } from "@myjobhunter/api-client/utils/serverDetail";
import { httpStatus } from "@platform/core/utils/httpStatus";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";
import { writeOutcome } from "@platform/core/utils/writeOutcome";
import { PHONE_CONNECTIONS_MESSAGES } from "../constants/connections";

/**
 * What to say when sending the connections file failed. An import replaces what was there rather than adding to it, so
 * sending the same file again is always safe, and a lost answer just says so. A refusal gives the server's own reason when it
 * had one, after the plain line. A 413 for the file's own size (or from a proxy, with no reason) says how to get a smaller one;
 * a 413 with another reason, such as a .zip whose Connections.csv is too large, gives that reason, which unzipping can't fix.
 * Null when a cache reset (sign-out, account change) called it off.
 */
export function connectionsImportFailure(error: unknown): string | null {
  if (isCancelledRequest(error)) return null;
  const status = httpStatus(error);
  if (status === 429) return MESSAGES.rateLimited;
  if (status === 413 && isFileSizeRefusal(error)) return `${MESSAGES.tooLarge} ${PHONE_CONNECTIONS_MESSAGES.unzipHint}`;
  if (writeOutcome(error) === "unknown") return MESSAGES.noAnswer;
  const reason = clientRefusalMessage(error, "");
  return reason === "" ? `${MESSAGES.importFailed}. ${PHONE_CONNECTIONS_MESSAGES.tryAgainOffer}` : `${MESSAGES.importFailed}: ${reason}`;
}

function isFileSizeRefusal(error: unknown): boolean {
  const detail = serverDetail(error);
  return detail === null || detail === MESSAGES.tooLarge;
}
