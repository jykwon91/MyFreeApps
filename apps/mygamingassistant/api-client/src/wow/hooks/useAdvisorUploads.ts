import { useCallback, useSyncExternalStore } from "react";
import { NO_UPLOADS, uploadsListeners, uploadsValue } from "../lib/advisor/uploadsStore";
import type { AdvisorUploads } from "../types/advisor/advisorUploads";

/** The kept uploads, and how to replace or forget them. */
export function useAdvisorUploads(): [AdvisorUploads, (next: AdvisorUploads) => void, () => void] {
  const uploads = useSyncExternalStore(uploadsListeners.subscribe, uploadsValue.read);
  const save = useCallback((next: AdvisorUploads) => {
    uploadsValue.write(next);
    uploadsListeners.notify();
  }, []);
  const clear = useCallback(() => {
    uploadsValue.write(NO_UPLOADS);
    uploadsListeners.notify();
  }, []);
  return [uploads, save, clear];
}
