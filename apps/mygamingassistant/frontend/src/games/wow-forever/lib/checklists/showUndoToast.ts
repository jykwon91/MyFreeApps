import { showToast } from "@platform/ui/lib/toast-store";

/** A confirmation with an Undo button; returns the toast's id. */
export function showUndoToast(message: string, undo: () => void): string {
  return showToast(message, "success", { label: "Undo", altText: `Undo: ${message}`, onClick: undo });
}
