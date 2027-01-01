import { useContext } from "react";
import { DeferredDeleteContext } from "../features/entries/DeferredDeleteContext";
import type { DeferredDelete } from "../types/DeferredDelete";

/** The app's delete with Undo, shared by every tab (DeferredDeleteProvider). */
export function useDeferredDelete(): DeferredDelete {
  const deferred = useContext(DeferredDeleteContext);
  if (!deferred) throw new Error("useDeferredDelete needs a DeferredDeleteProvider above it.");
  return deferred;
}
