import { ADVISOR_FILE_COPY } from "@mygamingassistant/api-client/wow/data/advisor/advisorFileCopy";
import { addUploadText } from "@mygamingassistant/api-client/wow/lib/advisor/addUploadText";
import { uploadNameProblem, uploadSizeProblem } from "@mygamingassistant/api-client/wow/lib/advisor/uploadFileProblem";
import type { AdvisorUploads } from "@mygamingassistant/api-client/wow/types/advisor/advisorUploads";
import { UploadProblem } from "@mygamingassistant/api-client/wow/types/advisor/uploadProblem";
import { reportClientError } from "@platform/mobile";
import { File } from "expo-file-system";
import { ADVISOR_FILE_ERROR_CODES, ADVISOR_FILE_ERROR_DESCRIPTIONS } from "../constants/wowAdvisorFile";
import type { PickedAdvisorFile } from "../types/PickedAdvisorFile";

/**
 * Adds one picked file to the kept uploads, on this phone only: nothing is sent anywhere. The name, the sizes (the picker's
 * and the copy's own) and the text are checked before the parser sees it, and the file is read off the JavaScript thread.
 * Throws an UploadProblem whose message is for the person; a failure nobody can act on is reported by its code alone,
 * with nothing from the file or its name.
 */
export async function readPickedAdvisorFile(picked: PickedAdvisorFile, uploads: AdvisorUploads, fullName: string): Promise<AdvisorUploads> {
  const early = uploadNameProblem(picked.name) ?? (picked.size === undefined ? null : uploadSizeProblem(picked.size));
  if (early) throw new UploadProblem(early);
  const file = new File(picked.uri);
  const sizeProblem = uploadSizeProblem(file.size);
  if (sizeProblem) throw new UploadProblem(sizeProblem);
  let text: string;
  try {
    text = await file.text();
  } catch {
    // Bytes that aren't UTF-8 can make the read itself fail.
    reportClientError({ description: ADVISOR_FILE_ERROR_DESCRIPTIONS.unreadable, code: ADVISOR_FILE_ERROR_CODES.unreadable });
    throw new UploadProblem(ADVISOR_FILE_COPY.unreadable);
  }
  try {
    return addUploadText(uploads, text, picked.lastModified, fullName);
  } catch (error) {
    if (error instanceof UploadProblem) throw error;
    reportClientError({ description: ADVISOR_FILE_ERROR_DESCRIPTIONS.unexpected, code: ADVISOR_FILE_ERROR_CODES.unexpected });
    throw new UploadProblem(ADVISOR_FILE_COPY.notSavedVariables);
  }
}
