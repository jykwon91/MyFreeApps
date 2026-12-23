import { ADVISOR_FILES_AT_ONCE } from "@mygamingassistant/api-client/wow/data/advisor/advisorConfig";
import { ADVISOR_FILE_COPY } from "@mygamingassistant/api-client/wow/data/advisor/advisorFileCopy";
import { useAdvisorUploads } from "@mygamingassistant/api-client/wow/hooks/useAdvisorUploads";
import { uploadsValue } from "@mygamingassistant/api-client/wow/lib/advisor/uploadsStore";
import type { AdvisorUploads } from "@mygamingassistant/api-client/wow/types/advisor/advisorUploads";
import { releasePickedFile, reportClientError } from "@platform/mobile";
import { openDocumentPicker } from "@platform/mobile/documentPicker";
import { useRef, useState } from "react";
import { ADVISOR_FILE_ERROR_CODES, ADVISOR_FILE_ERROR_DESCRIPTIONS, ADVISOR_PICKER_TYPES } from "../../../constants/wowAdvisorFile";
import type { AdvisorFilePhase } from "../../../types/AdvisorFilePhase";
import type { AdvisorFileOutcome } from "../../../types/AdvisorFileOutcome";
import { nextFrame } from "../../../utils/nextFrame";
import { advisorFileProblemText } from "../../../utils/advisorFileProblemText";
import { readPickedAdvisorFile } from "../../../utils/readPickedAdvisorFile";

/**
 * Picks Syndicator.lua and MGAProfessions.lua for one character and keeps what the Advisor reads from them, on this phone
 * only. `forget` removes it. Picking again while one is under way does nothing, and backing out of the picker is silent.
 * Each file is read on its own: one that can't be used is named in the problem and the others are still kept.
 * The picker's copies are let go of however it ends.
 */
export function useImportAdvisorFiles(fullName: string) {
  const [uploads, save, forgetUploads] = useAdvisorUploads();
  const [phase, setPhase] = useState<AdvisorFilePhase>("idle");
  const [problem, setProblem] = useState<string | null>(null);
  const busy = useRef(false);

  async function pick(): Promise<AdvisorFileOutcome> {
    if (busy.current) return { kind: "cancelled" };
    busy.current = true;
    setProblem(null);
    setPhase("picking");
    try {
      return await run();
    } finally {
      busy.current = false;
      setPhase("idle");
    }
  }

  async function run(): Promise<AdvisorFileOutcome> {
    let result;
    try {
      result = await openDocumentPicker({ type: ADVISOR_PICKER_TYPES, multiple: true });
    } catch {
      reportClientError({ description: ADVISOR_FILE_ERROR_DESCRIPTIONS.pickerFailed, code: ADVISOR_FILE_ERROR_CODES.pickerFailed });
      return failed(ADVISOR_FILE_COPY.pickerFailed);
    }
    if (result.canceled) return { kind: "cancelled" };
    try {
      if (result.assets.length > ADVISOR_FILES_AT_ONCE) return failed(ADVISOR_FILE_COPY.tooMany);
      setPhase("reading");
      await nextFrame();
      let next = uploadsValue.read();
      const skipped: string[] = [];
      for (const asset of result.assets) {
        try {
          next = await readPickedAdvisorFile(asset, next, fullName);
        } catch (error) {
          skipped.push(`${asset.name}: ${advisorFileProblemText(error)}`);
        }
      }
      if (skipped.length === result.assets.length) return failed(skipped.join(" "));
      save(next);
      if (skipped.length === 0) return { kind: "saved" };
      setProblem(skipped.join(" "));
      return { kind: "saved", skipped: skipped.join(" ") };
    } catch (error) {
      return failed(advisorFileProblemText(error));
    } finally {
      result.assets.forEach((asset) => releasePickedFile(asset.uri));
    }
  }

  /** Forgetting the files leaves nothing for an earlier problem to be about. Returns what was kept, for an Undo. */
  function forget(): AdvisorUploads {
    const before = uploads;
    setProblem(null);
    forgetUploads();
    return before;
  }

  function failed(message: string): AdvisorFileOutcome {
    setProblem(message);
    return { kind: "problem", message };
  }

  return { uploads, phase, problem, pick, forget, restore: save };
}
