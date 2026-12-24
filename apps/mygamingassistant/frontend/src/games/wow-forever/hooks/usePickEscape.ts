import { useEffect } from "react";

/** "Choose on map": Esc leaves it (before Esc clears a selection or zooms out). */
export function usePickEscape(isPicking: boolean, cancel: () => void): void {
  useEffect(() => {
    if (!isPicking) return;
    function escape(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.preventDefault();
      cancel();
    }
    document.addEventListener("keydown", escape, true);
    return () => document.removeEventListener("keydown", escape, true);
  }, [isPicking, cancel]);
}
