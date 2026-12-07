import { useAnnouncement } from "@platform/mobile";
import { useState } from "react";
import { TICK_ANNOUNCE_DELAY_MS } from "../../../constants/wowChecklists";

/** Says what a tick did ("Hogger seen. 13 seen.") once the taps stop, never when the screen opens. Returns what to call with the words. */
export function useTickAnnouncement(): (message: string) => void {
  const [message, setMessage] = useState<string | undefined>(undefined);
  useAnnouncement(message, "polite", { delayMs: TICK_ANNOUNCE_DELAY_MS });
  return setMessage;
}
