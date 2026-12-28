import { useContext, useEffect, useState } from "react";
import { ToastInsetContext } from "../components/ToastInsetContext";

/**
 * Lifts the toast `points` higher while `isEnabled` (the screen is showing), so it clears a bar the screen
 * pins at the bottom, such as a note box and its Save, keyboard up or not. Each screen's lift is its own:
 * the latest one showing applies, and when it stops the one before it applies again.
 */
export function useToastBottomInset(points: number, isEnabled: boolean): void {
  const insets = useContext(ToastInsetContext);
  if (!insets) throw new Error("useToastBottomInset needs a ToastProvider above it.");
  const [key] = useState(() => Symbol("toast inset"));
  const { set, remove } = insets;
  useEffect(() => {
    if (!isEnabled) return undefined;
    set(key, points);
    return () => remove(key);
  }, [set, remove, key, points, isEnabled]);
}
