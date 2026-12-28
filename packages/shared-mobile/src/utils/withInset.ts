import type { ToastInset } from "../types/ToastInset";

/** The insets with `next` set: in its place if its screen already had one (so a bar changing height keeps its order), else last. */
export function withInset(insets: readonly ToastInset[], next: ToastInset): readonly ToastInset[] {
  if (!insets.some((inset) => inset.key === next.key)) return [...insets, next];
  return insets.map((inset) => (inset.key === next.key ? next : inset));
}
