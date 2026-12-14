import { useState, type ChangeEvent } from "react";
import { showError, showSuccess } from "@platform/ui";
import { useAdvisorUploads } from "@mygamingassistant/api-client/wow/hooks/useAdvisorUploads";
import { addUpload } from "@mygamingassistant/api-client/wow/lib/advisor/readUpload";

export interface ReadBagFiles {
  reading: boolean;
  error: string | null;
  /** The file input's onChange: reads each picked file in the browser and keeps the result on this device. */
  pickFiles: (event: ChangeEvent<HTMLInputElement>) => Promise<void>;
}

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
      showSuccess("File read. Your items are up to date with it.");
    } catch (e) {
      const message = e instanceof Error ? e.message : "That file couldn't be read.";
      setError(message);
      showError(message);
    }
    setReading(false);
    // So picking the same file again (after the game rewrote it) is noticed.
    input.value = "";
  }

  return { reading, error, pickFiles };
}
