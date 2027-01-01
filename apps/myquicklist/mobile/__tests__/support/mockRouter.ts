import { useEffect, useSyncExternalStore } from "react";

type Params = Record<string, string | undefined>;

let params: Params = {};
let isFocused = true;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function changed(): void {
  listeners.forEach((listener) => listener());
}

/** Starts a test with no route params, and the screen in focus. */
export function resetMockParams(): void {
  params = {};
  isFocused = true;
}

/** Leaves the tab (false) or comes back to it (true), as switching tabs does. */
export function setScreenFocused(focused: boolean): void {
  isFocused = focused;
  changed();
}

/** expo-router as a tab screen sees it: params that setParams changes in place, and focus that tests can move. */
export const MOCK_ROUTER = {
  useIsFocused: () => useSyncExternalStore(subscribe, () => isFocused),
  useFocusEffect: (effect: () => void | (() => void)) => {
    const focused = useSyncExternalStore(subscribe, () => isFocused);
    useEffect(() => (focused ? effect() : undefined), [effect, focused]);
  },
  useLocalSearchParams: () => useSyncExternalStore(subscribe, () => params),
  useRouter: () => MOCK_ROUTER.router,
  router: {
    navigate: jest.fn(),
    push: jest.fn(),
    setParams: jest.fn((next: Params) => {
      params = { ...params, ...next };
      changed();
    }),
  },
};
