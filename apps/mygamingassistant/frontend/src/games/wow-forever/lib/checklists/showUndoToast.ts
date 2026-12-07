import { showSuccess } from "@platform/ui/lib/toast-store";

/** A confirmation with an Undo button. */
export function showUndoToast(message: string, undo: () => void): void {
  showSuccess(message, { label: "Undo", altText: `Undo: ${message}`, onClick: undo });
}
