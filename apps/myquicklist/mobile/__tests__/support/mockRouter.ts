import { useSyncExternalStore } from "react";
import { useEffect } from "react";

type Params = Record<string, string | undefined>;

let params: Params = {};
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Starts a test with no route params. */
export function resetMockParams(): void {
  params = {};
}

/** expo-router as a tab screen sees it: params that setParams changes in place, and focus once mounted. */
export const MOCK_ROUTER = {
  useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  useLocalSearchParams: () => useSyncExternalStore(subscribe, () => params),
  router: {
    navigate: jest.fn(),
    setParams: jest.fn((next: Params) => {
      params = { ...params, ...next };
      listeners.forEach((listener) => listener());
    }),
  },
};
