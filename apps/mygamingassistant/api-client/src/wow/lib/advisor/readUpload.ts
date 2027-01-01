/** One uploaded file → what it adds to the kept uploads. Pure; throws with a message the page can show. */
import { parseSavedVariables } from "../savedVariables/parseSavedVariables";
import { bagCharacters, readBags } from "./readBags";
import { readCraftingLog } from "./readCraftingLog";
import { UploadProblem } from "../../types/advisor/uploadProblem";
import type { AdvisorUploads } from "../../types/advisor/advisorUploads";

export function addUpload(uploads: AdvisorUploads, text: string, savedAt: number, fullName: string): AdvisorUploads {
  const file = parseSavedVariables(text);
  if ("SYNDICATOR_DATA" in file) {
    const bags = readBags(file, fullName, savedAt);
    if (!bags) {
      const has = bagCharacters(file).join(", ") || "no characters";
      throw new UploadProblem(`That Syndicator file has no ${fullName} (it has ${has}).`, `In the game, log in on ${fullName}, open your bank and type /reload, then pick the file again.`);
    }
    return { ...uploads, bags: { ...uploads.bags, [fullName.toLowerCase()]: bags } };
  }
  if ("MGAProfessionsSettings" in file) return { ...uploads, log: readCraftingLog(file, savedAt) };
  throw new UploadProblem("That isn't Syndicator.lua or MGAProfessions.lua.");
}
