import { useState } from "react";
import { useLocation } from "react-router-dom";

/**
 * The newest looked-up name as it was when this visit to the page began, or null. A name that arrives
 * later (another tab's lookup) must not move a visitor who is already on the page.
 */
export function useNewestCharacterOnOpen(recent: readonly string[]): string | null {
  const { key } = useLocation();
  const newest = recent[0] ?? null;
  const [opened, setOpened] = useState({ key, newest });
  if (opened.key === key) return opened.newest;
  setOpened({ key, newest });
  return newest;
}
