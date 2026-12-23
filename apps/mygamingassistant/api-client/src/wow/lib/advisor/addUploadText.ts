import { ADVISOR_FILE_COPY } from "../../data/advisor/advisorFileCopy";
import type { AdvisorUploads } from "../../types/advisor/advisorUploads";
import { UploadProblem } from "../../types/advisor/uploadProblem";
import { LuaParseError } from "../savedVariables/luaParseError";
import { addUpload } from "./readUpload";
import { uploadTextProblem } from "./uploadFileProblem";

/**
 * `addUpload` for a picked file's text, which is checked first. Every way the person's file can be wrong is an UploadProblem
 * with words to show; anything else thrown is a bug, left for the caller to report.
 */
export function addUploadText(uploads: AdvisorUploads, text: string, savedAt: number, fullName: string): AdvisorUploads {
  const problem = uploadTextProblem(text);
  if (problem) throw new UploadProblem(problem);
  try {
    return addUpload(uploads, text, savedAt, fullName);
  } catch (error) {
    if (error instanceof LuaParseError) throw new UploadProblem(ADVISOR_FILE_COPY.notSavedVariables);
    throw error;
  }
}
