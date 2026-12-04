import { act, renderHook } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { SessionContext } from "../auth/SessionContext";
import { useSignedInEmail } from "../hooks/useSignedInEmail";
import type { MobileSession } from "../types/MobileSession";
import type { SessionState } from "../types/SessionState";

function sessionStartingAs(initial: SessionState) {
  let state = initial;
  const listeners = new Set<() => void>();
  const session = {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  } as unknown as MobileSession;
  return {
    wrapper: ({ children }: { children: ReactNode }) => <SessionContext.Provider value={session}>{children}</SessionContext.Provider>,
    become: (next: SessionState) =>
      act(async () => {
        state = next;
        listeners.forEach((listener) => listener());
      }),
  };
}

it("follows the session from a launch that hasn't read it yet to signed in, then out", async () => {
  const { wrapper, become } = sessionStartingAs({ status: "restoring" });
  const { result } = await renderHook(() => useSignedInEmail(), { wrapper });
  expect(result.current).toBeNull();

  await become({ status: "signedIn", email: "a@example.com", sessionId: "s" });
  expect(result.current).toBe("a@example.com");

  await become({ status: "signedOut", endedByServer: true, lastEmail: "a@example.com" });
  expect(result.current).toBeNull();
});

it("changes with the account signed in", async () => {
  const { wrapper, become } = sessionStartingAs({ status: "signedIn", email: "a@example.com", sessionId: "s" });
  const { result } = await renderHook(() => useSignedInEmail(), { wrapper });

  await become({ status: "signedIn", email: "b@example.com", sessionId: "t" });
  expect(result.current).toBe("b@example.com");
});
