import { useEffect, type RefObject } from "react";
import type { TextInputRef } from "../types/TextInputRef";
import { useActiveScreen } from "./useActiveScreen";

/** Opens the keyboard on `field` whenever its screen shows: at launch, on coming back to the tab, and back from the background. */
export function useKeyboardOnShow(field: RefObject<TextInputRef | null>): void {
  const isShowing = useActiveScreen();
  useEffect(() => {
    if (isShowing) field.current?.focus();
  }, [isShowing, field]);
}
