import { ADVISOR_FILE_EXTENSION, ADVISOR_FILE_MAX_BYTES } from "../../data/advisor/advisorConfig";
import { ADVISOR_FILE_COPY } from "../../data/advisor/advisorFileCopy";

// A text file has no NUL bytes, and bytes that aren't UTF-8 read as the replacement character.
const NUL = "\u0000";
const REPLACEMENT = "\uFFFD";

/** Why a file can't be read, judged by its name only; null when its name is fine. */
export function uploadNameProblem(name: string): string | null {
  return name.toLowerCase().endsWith(ADVISOR_FILE_EXTENSION) ? null : ADVISOR_FILE_COPY.notLua;
}

/** Why a file can't be read, judged by its size in bytes; null when it is fine to read. */
export function uploadSizeProblem(bytes: number): string | null {
  if (!Number.isFinite(bytes) || bytes < 0 || bytes > ADVISOR_FILE_MAX_BYTES) return ADVISOR_FILE_COPY.tooBig;
  return bytes === 0 ? ADVISOR_FILE_COPY.empty : null;
}

/** Why a file's text can't be parsed: it's empty or isn't text. */
export function uploadTextProblem(text: string): string | null {
  if (text.trim() === "") return ADVISOR_FILE_COPY.empty;
  return text.includes(NUL) || text.includes(REPLACEMENT) ? ADVISOR_FILE_COPY.notText : null;
}
