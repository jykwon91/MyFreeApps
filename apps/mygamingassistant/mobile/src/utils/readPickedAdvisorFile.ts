import { ADVISOR_FILE_COPY } from "@mygamingassistant/api-client/wow/data/advisor/advisorFileCopy";
import { addUpload } from "@mygamingassistant/api-client/wow/lib/advisor/readUpload";
import { uploadNameProblem, uploadSizeProblem, uploadTextProblem } from "@mygamingassistant/api-client/wow/lib/advisor/uploadFileProblem";
import type { AdvisorUploads } from "@mygamingassistant/api-client/wow/types/advisor/advisorUploads";
import { UploadProblem } from "@mygamingassistant/api-client/wow/types/advisor/uploadProblem";
import { reportClientError } from "@platform/mobile";
import { File } from "expo-file-system";
import { ADVISOR_FILE_ERROR_CODES, ADVISOR_FILE_ERROR_DESCRIPTIONS } from "../constants/wowAdvisorFile";
import type { PickedAdvisorFile } from "../types/PickedAdvisorFile";

/**
 * Adds one picked file to the kept uploads, on this phone only: nothing is sent anywhere. The name, the sizes (the picker's
 * and the copy's own) and the text are checked before the parser sees it. Throws an UploadProblem whose message is for the
 * person; a failure nobody can act on is reported by its code alone, with nothing from the file or its name.
 */
export function readPickedAdvisorFile(picked: PickedAdvisorFile, uploads: AdvisorUploads, fullName: string): AdvisorUploads {
  const early = uploadNameProblem(picked.name) ?? (picked.size === undefined ? null : uploadSizeProblem(picked.size));
  if (early) throw new UploadProblem(early);
  const file = new File(picked.uri);
  let text: string;
  try {
    const sizeProblem = uploadSizeProblem(file.size);
    if (sizeProblem) throw new UploadProblem(sizeProblem);
    text = file.textSync();
  } catch (error) {
    if (error instanceof UploadProblem) throw error;
    // Bytes that aren't UTF-8 can make the read itself fail.
    reportClientError({ description: ADVISOR_FILE_ERROR_DESCRIPTIONS.unreadable, code: ADVISOR_FILE_ERROR_CODES.unreadable });
    throw new UploadProblem(ADVISOR_FILE_COPY.unreadable);
  }
  const textProblem = uploadTextProblem(text);
  if (textProblem) throw new UploadProblem(textProblem);
  try {
    return addUpload(uploads, text, picked.lastModified, fullName);
  } catch (error) {
    if (error instanceof UploadProblem) throw error;
    // The parser's own refusal (a file that is cut off, or code) is expected; anything else is a bug worth knowing of.
    if (!isParserRefusal(error)) reportClientError({ description: ADVISOR_FILE_ERROR_DESCRIPTIONS.unexpected, code: ADVISOR_FILE_ERROR_CODES.unexpected });
    throw new UploadProblem(ADVISOR_FILE_COPY.notSavedVariables);
  }
}

function isParserRefusal(error: unknown): boolean {
  return error instanceof Error && error.message.startsWith("Not a SavedVariables file");
}
