import { useCallback, useEffect, useRef } from "react";
import { dismissToast } from "@platform/ui";
import { showUndoToast } from "@/games/wow-forever/lib/checklists/showUndoToast";
import { guardedUndo } from "@mygamingassistant/api-client/wow/lib/undo/guardedUndo";

/**
 * `showUndoToast` tied to the page that shows it: once the page unmounts (a class switch or another route) its
 * toasts close and a late Undo does nothing, so it can't write a stale query onto the page the player moved to.
 */
export function useUndoToast(): (message: string, undo: () => void) => void {
  const mounted = useRef(true);
  const shown = useRef<string[]>([]);

  useEffect(() => {
    mounted.current = true;
    const ids = shown.current;
    return () => {
      mounted.current = false;
      ids.splice(0).forEach(dismissToast);
    };
  }, []);

  return useCallback((message, undo) => {
    shown.current.push(showUndoToast(message, guardedUndo(() => mounted.current, undo)));
  }, []);
}
