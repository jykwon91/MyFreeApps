import { useEffect } from "react";
import { mockRouter } from "./mockRouter";

/** expo-router's `router` and `usePreventRemove`, for jest.mock on a screen that guards leaving: the guard is recorded on mockRouter. */
export const mockExpoRouterWithLeaveGuard = {
  router: { back: () => mockRouter.back(), canGoBack: () => true, push: (path: string) => mockRouter.push(path) },
  usePreventRemove: (active: boolean, callback: (event: { repeat: () => void }) => void) => {
    mockRouter.preventRemove.active = active;
    mockRouter.preventRemove.callback = callback;
    // Leaving the screen ends the guard, as the real hook does.
    useEffect(
      () => () => {
        mockRouter.preventRemove.active = false;
      },
      [],
    );
  },
};
