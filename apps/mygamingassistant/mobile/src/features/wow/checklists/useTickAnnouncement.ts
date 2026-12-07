import { useAnnouncement } from "@platform/mobile";
import { useEffect, useState } from "react";
import { TICK_ANNOUNCE_DELAY_MS } from "../../../constants/wowChecklists";

/**
 * Says what a tick did ("Hogger seen. 13 seen.") once the taps stop, never when the screen opens. Returns what to call with the words.
 * The words are forgotten once said, so the same words said again later are read again.
 */
export function useTickAnnouncement(): (message: string) => void {
  const [message, setMessage] = useState<string | undefined>(undefined);
  useAnnouncement(message, "polite", { delayMs: TICK_ANNOUNCE_DELAY_MS });
  useEffect(() => {
    if (message === undefined) return;
    const forgotten = setTimeout(() => setMessage(undefined), TICK_ANNOUNCE_DELAY_MS + 1);
    return () => clearTimeout(forgotten);
  }, [message]);
  return setMessage;
}
