import { AppState } from "react-native";
import type { AppActiveWait } from "../types/AppActiveWait";

/**
 * Resolves once the app is in the foreground: at once if it is, else on its next return. A permission
 * answer can arrive while the learner is away (Home pressed over the dialog), and recording must not
 * begin until they are back. `cancel` ends the wait early (resolving it, so its caller finds the
 * attempt gone) and removes the listener.
 */
export function untilAppActive(): AppActiveWait {
  if (AppState.currentState === "active") return { active: Promise.resolve(), cancel: () => {} };
  let release = () => {};
  const active = new Promise<void>((resolve) => {
    let isReleased = false;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") release();
    });
    release = () => {
      if (isReleased) return;
      isReleased = true;
      subscription.remove();
      resolve();
    };
  });
  return { active, cancel: () => release() };
}
