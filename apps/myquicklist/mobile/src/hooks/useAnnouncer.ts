import { useAnnouncement } from "@platform/mobile";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * A screen's spoken messages ("Saved.", "Filed in Groceries."): `announce`
 * reads one politely, even the same words twice in a row. Tabs stay mounted,
 * so a screen that isn't showing (`isShowing` false) stays quiet, and a note
 * on two tabs is announced once.
 */
export function useAnnouncer(isShowing: boolean): (text: string) => void {
  const [said, setSaid] = useState<{ text: string; count: number }>({ text: "", count: 0 });
  const showing = useRef(isShowing);
  useEffect(() => {
    showing.current = isShowing;
  }, [isShowing]);
  useAnnouncement(said.text === "" ? undefined : said.text, "polite", { repeatKey: said.count });
  return useCallback((text: string) => {
    if (showing.current) setSaid((previous) => ({ text, count: previous.count + 1 }));
  }, []);
}
