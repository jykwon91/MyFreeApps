import type { SessionState } from "@platform/mobile";
import { watchAccountForReminder } from "../src/utils/watchAccountForReminder";

function fakeSession(first: SessionState) {
  let state = first;
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    move(next: SessionState) {
      state = next;
      listeners.forEach((listener) => listener());
    },
  };
}

const ALICE: SessionState = { status: "signedIn", email: "a@example.com", sessionId: "s1" };

describe("noticing the account has gone", () => {
  it.each([
    ["the owner signs out", { status: "signedOut", endedByServer: false, lastEmail: "a@example.com" }],
    ["the server ends the session", { status: "signedOut", endedByServer: true, lastEmail: "a@example.com" }],
    ["the account is deleted", { status: "signedOut", endedByServer: false, lastEmail: null, accountDeleted: "confirmed" }],
    ["someone else signs in", { status: "signedIn", email: "b@example.com", sessionId: "s2" }],
  ] satisfies [string, SessionState][])("when %s", (_name, next) => {
    const session = fakeSession(ALICE);
    const onLeft = jest.fn();
    watchAccountForReminder(session, onLeft);

    session.move(next);

    expect(onLeft).toHaveBeenCalledTimes(1);
  });

  it("not while the stored session is being read, or when the same person signs in again", () => {
    const session = fakeSession({ status: "restoring" });
    const onLeft = jest.fn();
    watchAccountForReminder(session, onLeft);

    session.move(ALICE);
    session.move({ status: "unreadable" });
    session.move({ ...ALICE, sessionId: "s2" });

    expect(onLeft).not.toHaveBeenCalled();
  });

  it("not once it is unsubscribed", () => {
    const session = fakeSession(ALICE);
    const onLeft = jest.fn();
    watchAccountForReminder(session, onLeft)();

    session.move({ status: "signedOut", endedByServer: true, lastEmail: null });

    expect(onLeft).not.toHaveBeenCalled();
  });
});
