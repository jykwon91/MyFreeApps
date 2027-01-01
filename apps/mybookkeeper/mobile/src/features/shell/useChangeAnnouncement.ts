import { useAnnouncement } from "@platform/mobile";
import { useState } from "react";

/**
 * Has a screen reader read out what a choice the person just changed (a month, an account) now shows, once per
 * change: never when the screen opens, and not again when saving or a refresh changes the figures. `describe` words
 * the answer for `current`, or the failure when there is no `data`. Returns the function to call with the choice
 * being moved to, just before it is applied.
 *
 * A choice that failed is read out like a change when its retry gets an answer. The count makes the same words read
 * again: going to a choice still loading and straight back to the one before has the same text.
 */
export function useChangeAnnouncement<Data>(current: string, data: Data | undefined, hasFailed: boolean, describe: (choice: string, data: Data | undefined) => string): (next: string) => void {
  // The choice a change just moved to, until it has been read out.
  const [toAnnounce, setToAnnounce] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<{ words: string | undefined; count: number }>({ words: undefined, count: 0 });
  // A choice that failed, until its retry gives an answer.
  const [failed, setFailed] = useState<string | null>(null);

  const hasAnswer = data !== undefined || hasFailed;
  let toSay: string | undefined;
  if (toAnnounce === current && hasAnswer) {
    setToAnnounce(null);
    toSay = describe(current, data);
  }
  if (hasFailed && failed !== current) {
    setFailed(current);
  } else if (data !== undefined && failed === current) {
    setFailed(null);
    toSay ??= describe(current, data);
  }
  if (toSay) setAnnouncement({ words: toSay, count: announcement.count + 1 });
  useAnnouncement(announcement.words, "assertive", { repeatKey: announcement.count });
  return setToAnnounce;
}
