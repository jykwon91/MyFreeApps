import type { ReactNode } from "react";
import { useDeferredDeleteState } from "../../hooks/useDeferredDeleteState";
import { DeferredDeleteContext } from "./DeferredDeleteContext";

interface DeferredDeleteProviderProps {
  children: ReactNode;
}

/** One delete-with-Undo for every tab, so a note hidden on Capture is hidden on Lists too. Sits inside the ToastProvider. */
export default function DeferredDeleteProvider({ children }: DeferredDeleteProviderProps) {
  return <DeferredDeleteContext.Provider value={useDeferredDeleteState()}>{children}</DeferredDeleteContext.Provider>;
}
