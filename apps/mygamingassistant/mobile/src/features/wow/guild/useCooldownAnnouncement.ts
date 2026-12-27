import { useAnnouncement } from "@platform/mobile";
import { useCallback, useState } from "react";

/**
 * Reads the cooldown note aloud once, politely, when "Refresh now" has been pressed and the note first appears. Opening the screen during a
 * cooldown stays silent, and the note's minutes counting down are not read again. Returns what the press handler calls.
 */
export function useCooldownAnnouncement(note: string | undefined): () => void {
  const [isPressed, setIsPressed] = useState(false);
  const [spoken, setSpoken] = useState<string | undefined>(undefined);
  const [hadNote, setHadNote] = useState(note !== undefined);
  if (note && !hadNote) setHadNote(true);
  if (note && isPressed && spoken === undefined) setSpoken(note);
  if (!note && hadNote) {
    // The cooldown is over: the next one is announced afresh. (A press made before the note exists survives until it does.)
    setHadNote(false);
    setIsPressed(false);
    setSpoken(undefined);
  }
  useAnnouncement(spoken, "polite");
  return useCallback(() => setIsPressed(true), []);
}
