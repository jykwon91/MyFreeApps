import { useContext, useEffect } from "react";
import { ToastInsetContext } from "../components/ToastInsetContext";

/**
 * Lifts the toast `points` higher while `isEnabled` (the screen is showing), so it clears a bar the screen
 * pins at the bottom, such as a note box and its Save, keyboard up or not. Back to its usual place after.
 */
export function useToastBottomInset(points: number, isEnabled: boolean): void {
  const setInset = useContext(ToastInsetContext);
  if (!setInset) throw new Error("useToastBottomInset needs a ToastProvider above it.");
  useEffect(() => {
    if (!isEnabled) return undefined;
    setInset(points);
    return () => setInset(0);
  }, [setInset, points, isEnabled]);
}
