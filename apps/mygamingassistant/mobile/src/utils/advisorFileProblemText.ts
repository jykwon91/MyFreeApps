import { ADVISOR_FILE_COPY } from "@mygamingassistant/api-client/wow/data/advisor/advisorFileCopy";
import { UploadProblem } from "@mygamingassistant/api-client/wow/types/advisor/uploadProblem";
import { reportClientError } from "@platform/mobile";
import { ADVISOR_FILE_ERROR_CODES, ADVISOR_FILE_ERROR_DESCRIPTIONS } from "../constants/wowAdvisorFile";

/**
 * What to tell the person about a file that failed. A failure that isn't one of the file's own problems is reported by its code alone
 * (nothing from the file or its name) and shown as "couldn't be read".
 */
export function advisorFileProblemText(error: unknown): string {
  if (error instanceof UploadProblem) return [error.message, error.nextStep].filter(Boolean).join(" ");
  reportClientError({ description: ADVISOR_FILE_ERROR_DESCRIPTIONS.unexpected, code: ADVISOR_FILE_ERROR_CODES.unexpected });
  return ADVISOR_FILE_COPY.unreadable;
}
