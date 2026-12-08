import type { ToastAction } from "../types/toast-action";
import type { ToastEvent } from "../types/toast-event";
import type { ToastVariant } from "../types/toast-variant";

type Listener = (toast: ToastEvent) => void;

const listeners = new Set<Listener>();
const dismissListeners = new Set<(id: string) => void>();

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Shows a toast and returns its id, for `dismiss`. `showError` and `showSuccess` are this without the id. */
function showToast(message: string, variant: ToastVariant, action?: ToastAction): string {
  const event: ToastEvent = {
    id: crypto.randomUUID(),
    message,
    variant,
    action,
  };
  listeners.forEach((listener) => listener(event));
  return event.id;
}

function showError(message: string, action?: ToastAction): void {
  showToast(message, "error", action);
}

/** An `action` adds a button such as "Undo". */
function showSuccess(message: string, action?: ToastAction): void {
  showToast(message, "success", action);
}

function subscribeDismiss(listener: (id: string) => void): () => void {
  dismissListeners.add(listener);
  return () => dismissListeners.delete(listener);
}

/** Closes a toast early (one whose action no longer applies, say). A toast already gone is ignored. */
function dismiss(id: string): void {
  dismissListeners.forEach((listener) => listener(id));
}

export { subscribe, subscribeDismiss, dismiss, showToast, showError, showSuccess };
