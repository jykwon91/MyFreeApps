import { useEffect } from "react";
import type { CalibrateShortcutsArgs } from "./CalibrateShortcutsArgs";

/**
 * Global keyboard shortcuts for the calibrate page: Ctrl/Cmd+S save, Ctrl/Cmd+Z
 * undo, Ctrl/Cmd+Shift+Z redo, 1/2/3 section, R recapture (region section),
 * ? help, Escape closes help. Ignored while typing in a form field.
 */
export function useCalibrateShortcuts({
  section,
  shortcutsOpen,
  setSection,
  setShortcutsOpen,
  onSave,
  onUndo,
  onRedo,
  onRecapture,
}: CalibrateShortcutsArgs): void {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "s") {
        e.preventDefault();
        onSave(section);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        onRedo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "z") {
        e.preventDefault();
        onUndo();
        return;
      }
      if (e.key === "1") {
        e.preventDefault();
        setSection("region");
      } else if (e.key === "2") {
        e.preventDefault();
        setSection("zones");
      } else if (e.key === "3") {
        e.preventDefault();
        setSection("dots");
      } else if (e.key === "r" && section === "region") {
        e.preventDefault();
        onRecapture();
      } else if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen(true);
      } else if (e.key === "Escape" && shortcutsOpen) {
        setShortcutsOpen(false);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [section, shortcutsOpen, setSection, setShortcutsOpen, onSave, onUndo, onRedo, onRecapture]);
}
