import { useState } from "react";
import { RAID_MESSAGES } from "../constants/wowRaid";

/** What to say aloud as reads are held back and when they start again: once each, not for every second of the wait. */
export function useRaidHoldAnnouncement(isHeld: boolean): string | undefined {
  const [wasHeld, setWasHeld] = useState(false);
  const [message, setMessage] = useState<string>();
  if (isHeld !== wasHeld) {
    setWasHeld(isHeld);
    setMessage(isHeld ? RAID_MESSAGES.heldStart : RAID_MESSAGES.heldEnded);
  }
  return message;
}
