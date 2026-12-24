import { LINKEDIN_CONNECTION_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInConnectionMessages";
import { linkedInFileProblem } from "@myjobhunter/api-client/utils/linkedInFileProblem";
import { PHONE_CONNECTIONS_MESSAGES } from "../constants/connections";

/**
 * What the import would refuse about the file the phone picked, said before it is sent. A file whose size the picker
 * didn't say is left to the server. A file that is too big says how to get just Connections.csv out of the export on a phone.
 */
export function connectionsFileProblem(file: { name: string; size?: number }): string | null {
  if (file.size === 0) return MESSAGES.emptyFile;
  const problem = linkedInFileProblem({ name: file.name, size: file.size ?? 0 });
  return problem === MESSAGES.tooLarge ? `${problem} ${PHONE_CONNECTIONS_MESSAGES.unzipHint}` : problem;
}
