import type { ToastAction } from "./ToastAction";
import type { ToastVariant } from "./ToastVariant";

/** The toast a ToastProvider is showing. */
export interface ShownToast {
  id: number;
  message: string;
  variant: ToastVariant;
  action?: ToastAction;
  isVisualOnly?: boolean;
}
