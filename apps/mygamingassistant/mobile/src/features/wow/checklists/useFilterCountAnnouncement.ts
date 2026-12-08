import { useEffect, useState } from "react";
import { useSettledAnnouncement } from "../shared/useSettledAnnouncement";

/**
 * Reads a list's count out once the changes stop, for a change of search or filter only: `key` names what the list is filtered by,
 * so a tick that leaves it alone says nothing here, and the same count is read again after a second change. Silent until the
 * reader has changed something (`hasInteracted`), never when the screen opens.
 */
export function useFilterCountAnnouncement(key: string, text: string, delayMs: number, hasInteracted: boolean): void {
  const [announced, setAnnounced] = useState({ key, text });
  if (announced.key !== key) setAnnounced({ key, text });
  const announceCount = useSettledAnnouncement(delayMs);
  useEffect(() => {
    if (hasInteracted) announceCount(announced.text);
  }, [announced, hasInteracted, announceCount]);
}
