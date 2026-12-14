import { useState, type ChangeEvent } from "react";
import type { ReadBagFiles } from "@/games/wow-forever/types/owned/readBagFiles";
import { showError, showSuccess } from "@platform/ui";
import { OWNED_COPY } from "@mygamingassistant/api-client/wow/data/owned/ownedCopy";
import { useAdvisorUploads } from "@mygamingassistant/api-client/wow/hooks/useAdvisorUploads";
import { addUpload } from "@mygamingassistant/api-client/wow/lib/advisor/readUpload";

/** Reads Syndicator.lua / MGAProfessions.lua files for one character. Nothing is sent anywhere. */
export function useReadBagFiles(fullName: string): ReadBagFiles {
  const [uploads, save] = useAdvisorUploads();
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pickFiles(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const files = [...(input.files ?? [])];
    if (files.length === 0) return;
    setReading(true);
    setError(null);
    let next = uploads;
    try {
      for (const file of files) next = addUpload(next, await file.text(), file.lastModified, fullName);
      save(next);
      showSuccess(OWNED_COPY.fileRead);
    } catch (e) {
      const message = e instanceof Error ? e.message : OWNED_COPY.fileUnreadable;
      setError(message);
      showError(message);
    }
    setReading(false);
    // So picking the same file again (after the game rewrote it) is noticed.
    input.value = "";
  }

  return { reading, error, pickFiles };
}
