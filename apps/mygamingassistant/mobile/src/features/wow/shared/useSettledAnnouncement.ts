import { useAnnouncement } from "@platform/mobile";
import { useEffect, useState } from "react";
import { TICK_ANNOUNCE_DELAY_MS } from "../../../constants/wowChecklists";

/**
 * Says what a tap did ("Hogger seen. 13 seen.", "Ignite, rank 3 of 5. 18 points left.") once the taps stop, never when the screen opens. Returns what to call with the words.
 * The words are forgotten once said, so the same words said again later are read again.
 */
export function useSettledAnnouncement(delayMs: number = TICK_ANNOUNCE_DELAY_MS): (message: string) => void {
  const [message, setMessage] = useState<string | undefined>(undefined);
  useAnnouncement(message, "polite", { delayMs });
  useEffect(() => {
    if (message === undefined) return;
    const forgotten = setTimeout(() => setMessage(undefined), delayMs + 1);
    return () => clearTimeout(forgotten);
  }, [message, delayMs]);
  return setMessage;
}
