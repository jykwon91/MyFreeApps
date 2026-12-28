import { useCallback } from "react";
import { useToast } from "@platform/ui";
import { CAPTURE_COPY } from "@myquicklist/api-client/constants/copy";
import { useCaptureEntry } from "@myquicklist/api-client/hooks/useCaptureEntry";
import { newClientId } from "@/utils/newClientId";

/** useCaptureEntry on the web: ids from the browser, and a toast when a save fails (the words stay in the box). */
export function usePageCaptureEntry(): { save: (text: string) => Promise<boolean>; isSaving: boolean } {
  const { save: capture, isSaving } = useCaptureEntry(newClientId);
  const { showError } = useToast();
  const save = useCallback(
    async (text: string): Promise<boolean> => {
      const saved = (await capture(text)) !== null;
      if (!saved && text.trim() !== "") showError(CAPTURE_COPY.saveFailed);
      return saved;
    },
    [capture, showError],
  );
  return { save, isSaving };
}
