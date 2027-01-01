import type { MobileSession } from "@platform/mobile";
import { watchSharedInbox } from "../src/features/outbox/watchSharedInbox";
import { memoryDropBox, ownerFileOf, type MemoryDropBox } from "./support/memorySharedInbox";

let mockBox: MemoryDropBox;
let mockLeft: (() => void) | null = null;
const mockReport = jest.fn();
jest.mock("@platform/mobile", () => ({
  ...jest.requireActual("@platform/mobile"),
  onAccountLeft: (_session: unknown, listener: () => void) => {
    mockLeft = listener;
    return () => undefined;
  },
  reportClientError: (...args: unknown[]) => mockReport(...args),
}));
jest.mock("expo-crypto", () => ({ randomUUID: () => "new-owner" }));
jest.mock("../src/features/outbox/sharedInbox", () => ({
  openSharedInbox: () => jest.requireActual("./support/memorySharedInbox").memorySharedInbox(mockBox),
}));

function sessionFor(email: string | null) {
  const state = { email, listener: () => undefined as void };
  const session = {
    currentAccount: () => state.email,
    subscribe: (listener: () => void) => {
      state.listener = listener;
      return () => undefined;
    },
  } as unknown as MobileSession;
  return { session, signIn: (next: string) => { state.email = next; state.listener(); } };
}

beforeEach(() => {
  mockBox = memoryDropBox();
  mockLeft = null;
  mockReport.mockClear();
});

const settle = () => new Promise((resolve) => setImmediate(resolve));

describe("watchSharedInbox", () => {
  it("makes the account's owner id at sign-in, with no outbox open", async () => {
    const { session, signIn } = sessionFor(null);
    watchSharedInbox(session);
    signIn("A@Example.com ");
    await settle();
    expect(mockBox.ownerFile).toBe(ownerFileOf("new-owner", "a@example.com"));
  });

  it("clears the drop box when the account leaves, owner id first", async () => {
    const { session } = sessionFor("a@example.com");
    watchSharedInbox(session);
    mockBox.ownerFile = ownerFileOf("old", "a@example.com");
    mockBox.files.set("x.json", "{}");
    mockLeft?.();
    await settle();
    expect(mockBox.log).toEqual(["delete owner", "clear files"]);
  });

  it("reports a clear that failed by code and kind, never throwing into the sign-out", async () => {
    const { session } = sessionFor("a@example.com");
    watchSharedInbox(session);
    mockBox.ownerUndeletable = true;
    expect(() => mockLeft?.()).not.toThrow();
    await settle();
    expect(mockReport).toHaveBeenCalledWith(expect.objectContaining({ code: "shared_inbox_clear_failed:Error" }));
  });
});
