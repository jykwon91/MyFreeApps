import { LINKEDIN_CONNECTION_MESSAGES as MESSAGES } from "../constants/linkedInConnectionMessages";
import { LINKEDIN_UPLOAD_EXTENSIONS, LINKEDIN_UPLOAD_MAX_BYTES } from "../constants/linkedInUploadLimits";

/** Why the server would refuse this file, so it isn't uploaded at all; null when it can be. */
export function linkedInFileProblem(file: { name: string; size: number }): string | null {
  const name = file.name.toLowerCase();
  if (!LINKEDIN_UPLOAD_EXTENSIONS.some((extension) => name.endsWith(extension))) return MESSAGES.wrongType;
  if (file.size > LINKEDIN_UPLOAD_MAX_BYTES) return MESSAGES.tooLarge;
  return null;
}
