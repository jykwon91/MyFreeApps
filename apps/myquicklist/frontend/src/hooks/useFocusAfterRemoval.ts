import { useCallback, useEffect, useRef, type RefObject } from "react";
import { captureFocusLanding, findFocusLandings } from "@platform/ui/utils/focus-landing";

const MENU_SELECTOR = '[role="menu"]';

function focusIsFree(): boolean {
  const active = document.activeElement;
  return !active || active === document.body || !active.isConnected;
}

/** Focus still in the menu that asked (it closes just after the row goes), so it isn't the user's. */
function focusInClosingMenu(): boolean {
  return document.activeElement?.closest(MENU_SELECTOR) != null;
}

function focusFirst(targets: readonly (HTMLElement | null)[]): void {
  for (const target of targets) {
    if (!target?.isConnected) continue;
    target.focus({ preventScroll: false });
    if (document.activeElement === target) return;
  }
}

/**
 * Watches the control that started an action that may remove its row (a move
 * off this list). Once the row is gone, and if nothing else took focus, focus
 * lands on the same control in the next row, else the previous one, else
 * `fallbackRef`, never on <body> (it waits for a menu that asked to close).
 * Watching stops at the next click or focus
 * move elsewhere, so a move the server refuses (the row comes back) is let go.
 */
export function useFocusAfterRemoval(fallbackRef: RefObject<HTMLElement | null>): (from: HTMLElement | null) => void {
  const stop = useRef<() => void>(() => undefined);
  useEffect(() => () => stop.current(), []);

  return useCallback(
    (from: HTMLElement | null) => {
      stop.current();
      if (from === null) return;
      const plan = captureFocusLanding(from);
      const landings: HTMLElement[] = [];
      const observer = new MutationObserver(() => {
        if (plan.element.isConnected) return;
        if (landings.length === 0) landings.push(...findFocusLandings(plan));
        if (focusInClosingMenu()) return;
        finish();
        if (focusIsFree()) focusFirst([...landings, fallbackRef.current]);
      });
      const onFocusIn = (event: FocusEvent) => {
        if (event.target !== plan.element) finish();
      };
      function finish() {
        observer.disconnect();
        document.removeEventListener("focusin", onFocusIn);
        document.removeEventListener("pointerdown", finish);
        stop.current = () => undefined;
      }
      observer.observe(document.body, { childList: true, subtree: true });
      document.addEventListener("focusin", onFocusIn);
      document.addEventListener("pointerdown", finish);
      stop.current = finish;
    },
    [fallbackRef],
  );
}
