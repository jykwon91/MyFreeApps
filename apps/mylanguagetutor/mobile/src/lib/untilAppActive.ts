import { AppState } from "react-native";

/**
 * Resolves once the app is in the foreground: at once if it is, else on its next return. A permission
 * answer can arrive while the learner is away (Home pressed over the dialog), and recording must not
 * begin until they are back.
 */
export function untilAppActive(): Promise<void> {
  if (AppState.currentState === "active") return Promise.resolve();
  return new Promise((resolve) => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      subscription.remove();
      resolve();
    });
  });
}
