import { isValidElement, type ReactNode } from "react";

const keys = new WeakMap<object, string>();
let next = 0;

/**
 * A stable key per page component (not per element), so each lazy page gets its own
 * Suspense boundary. Two lazy routes in the same slot would otherwise share one boundary,
 * and a navigation between them, which React Router runs in a transition, keeps showing the
 * old page with no fallback until the new chunk arrives. Same page, new params: same key,
 * so nothing remounts.
 */
export function pageBoundaryKey(node: ReactNode): string | undefined {
  if (!isValidElement(node) || typeof node.type === "string") return undefined;
  let key = keys.get(node.type);
  if (key === undefined) {
    key = String(next++);
    keys.set(node.type, key);
  }
  return key;
}
