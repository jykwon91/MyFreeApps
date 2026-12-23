import { useEffect, useState } from "react";
import { useBlocker } from "react-router-dom";
import type { DirtyLeaveGuard } from "./DirtyLeaveGuard";

/**
 * Guards unsaved edits: blocks in-app navigation to another path (react-router
 * `useBlocker`) and prompts on tab close / reload (`beforeunload`). Query-only
 * changes on the same path are never blocked.
 */
export function useDirtyLeaveGuard(hasAnyDirty: boolean): DirtyLeaveGuard {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      hasAnyDirty && currentLocation.pathname !== nextLocation.pathname,
  );
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Open the confirm dialog when the router blocks navigation.
  // Uses setState-during-render (React-idiomatic getDerivedStateFromProps equivalent).
  const [prevBlockerState, setPrevBlockerState] = useState(blocker.state);
  if (prevBlockerState !== blocker.state) {
    setPrevBlockerState(blocker.state);
    if (blocker.state === "blocked") {
      setConfirmOpen(true);
    }
  }

  useEffect(() => {
    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (!hasAnyDirty) return;
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasAnyDirty]);

  return {
    confirmOpen,
    confirmLeave: () => {
      setConfirmOpen(false);
      blocker.proceed?.();
    },
    cancelLeave: () => {
      setConfirmOpen(false);
      blocker.reset?.();
    },
  };
}
