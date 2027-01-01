import { guardedUndo } from "@mygamingassistant/api-client/wow/lib/undo/guardedUndo";
import { useToast } from "@platform/mobile";
import { useIsFocused } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import { TALENT_MESSAGES } from "../constants/wowTalents";

/**
 * A success toast with an Undo, tied to the screen that shows it: once the screen is left (a class switch, another page) its
 * toasts close and a late Undo does nothing, so it can't write an old query onto the page the player moved to.
 */
export function useUndoToast(): (message: string, undo: () => void, hint: string) => void {
  const { showToast, dismissToast } = useToast();
  const isFocused = useIsFocused();
  const isActive = useRef(true);
  const shown = useRef<string[]>([]);

  useEffect(() => {
    isActive.current = isFocused;
    const messages = shown.current;
    if (!isFocused) messages.splice(0).forEach(dismissToast);
  }, [isFocused, dismissToast]);

  useEffect(() => {
    const messages = shown.current;
    return () => {
      isActive.current = false;
      messages.splice(0).forEach(dismissToast);
    };
  }, [dismissToast]);

  return useCallback(
    (message, undo, hint) => {
      shown.current.push(message);
      showToast(message, "success", { label: TALENT_MESSAGES.undo, accessibilityHint: hint, onPress: guardedUndo(() => isActive.current, undo) });
    },
    [showToast],
  );
}
