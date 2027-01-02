import { OUTBOX_STATUS } from "@platform/core/constants/outbox";
import { memoryOutboxRows, memoryOutboxStore } from "@platform/core/__tests__/support/memoryOutboxStore";
import type { SendOutcome } from "@platform/core/types/outbox/send-outcome";
import type { NewOutboxRow } from "@platform/core/types/outbox/new-outbox-row";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import * as errorReporter from "../errorReporting/errorReporter";
import { useOutboxEngine } from "../outbox/useOutboxEngine";
import type { OutboxEngineOptions } from "../types/OutboxEngineOptions";

jest.mock("@react-native-community/netinfo", () => ({ addEventListener: () => () => undefined }));

const ACCOUNT = "alice@example.com";

function row(clientId: string, overrides: Partial<NewOutboxRow> = {}): NewOutboxRow {
  return {
    client_id: clientId,
    account_id: ACCOUNT,
    kind: "note",
    payload: {},
    file_uri: null,
    depends_on: null,
    attempts: 0,
    next_attempt_at: 0,
    status: OUTBOX_STATUS.QUEUED,
    captured_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function options(overrides: Partial<OutboxEngineOptions<string>>): OutboxEngineOptions<string> {
  return {
    openStore: () => Promise.resolve(memoryOutboxStore(memoryOutboxRows())),
    senders: {},
    accountId: () => ACCOUNT,
    subscribeSession: () => () => undefined,
    keepRow: () => true,
    sendable: (rows) => rows,
    isHeld: () => false,
    onSent: () => undefined,
    syncingWaitMs: 1_000,
    noun: "notes",
    ...overrides,
  };
}

describe("useOutboxEngine", () => {
  it("reads the signed-in account's rows of kinds the app sends, and leaves another account's and unknown kinds", async () => {
    const data = memoryOutboxRows();
    const store = memoryOutboxStore(data);
    await store.add(row("mine"));
    await store.add(row("newer-build", { kind: "from-the-future" }));
    await store.add(row("bobs", { account_id: "bob@example.com" }));

    const { result } = await renderHook(() => useOutboxEngine(options({ openStore: () => Promise.resolve(store), keepRow: (saved) => saved.kind === "note" })));

    await waitFor(() => expect(result.current.rows.map((saved) => saved.client_id)).toEqual(["mine"]));
  });

  it("says a failing row is waiting to sync, and a fresh one is not", async () => {
    const store = memoryOutboxStore(memoryOutboxRows());
    await store.add(row("failing", { attempts: 2 }));

    const { result } = await renderHook(() => useOutboxEngine(options({ openStore: () => Promise.resolve(store) })));

    await waitFor(() => expect(result.current.isWaitingToSync).toBe(true));
  });

  it("does not say waiting to sync for a row that has not been tried yet", async () => {
    const store = memoryOutboxStore(memoryOutboxRows());
    await store.add(row("fresh"));

    const { result } = await renderHook(() => useOutboxEngine(options({ openStore: () => Promise.resolve(store) })));

    await waitFor(() => expect(result.current.rows).toHaveLength(1));
    expect(result.current.isWaitingToSync).toBe(false);
  });

  it("runs the store's housekeeping once, each time it opens, and reports a failure instead of throwing", async () => {
    const onStoreOpened = jest.fn().mockResolvedValue(undefined);
    const { result } = await renderHook(() => useOutboxEngine(options({ onStoreOpened })));
    await act(async () => {
      await result.current.ready();
      await result.current.ready();
    });

    expect(onStoreOpened).toHaveBeenCalledTimes(1);

    const reported = jest.spyOn(errorReporter, "reportClientError").mockImplementation(() => undefined);
    const throwing = jest.fn(() => {
      throw new Error("disk");
    });
    await renderHook(() => useOutboxEngine(options({ onStoreOpened: throwing as unknown as OutboxEngineOptions<string>["onStoreOpened"] })));
    await waitFor(() => expect(reported).toHaveBeenCalledWith(expect.objectContaining({ description: "Couldn't tidy up the notes kept on this phone" })));
  });

  it("takes in what the app brings before a drain sends, and sends on even if that fails", async () => {
    const order: string[] = [];
    const send = jest.fn((): Promise<SendOutcome<string>> => {
      order.push("send");
      return Promise.resolve({ kind: "sent", result: "ok" });
    });
    const store = memoryOutboxStore(memoryOutboxRows());
    await store.add(row("waiting"));
    const beforeDrain = jest.fn(() => {
      order.push("take in");
      return Promise.reject(new Error("drop box"));
    });
    const reported = jest.spyOn(errorReporter, "reportClientError").mockImplementation(() => undefined);

    await renderHook(() => useOutboxEngine(options({ openStore: () => Promise.resolve(store), senders: { note: send }, beforeDrain })));

    await waitFor(() => expect(order).toEqual(["take in", "send"]));
    expect(reported).toHaveBeenCalledWith(expect.objectContaining({ description: "Couldn't take in the notes waiting to be sent" }));
  });

  it("still drains, and reports it, when beforeDrain throws before it returns a promise", async () => {
    const send = jest.fn((): Promise<SendOutcome<string>> => Promise.resolve({ kind: "sent", result: "ok" }));
    const store = memoryOutboxStore(memoryOutboxRows());
    await store.add(row("waiting"));
    const reported = jest.spyOn(errorReporter, "reportClientError").mockImplementation(() => undefined);
    const beforeDrain = (): Promise<void> => {
      throw new Error("sync failure");
    };

    await renderHook(() => useOutboxEngine(options({ openStore: () => Promise.resolve(store), senders: { note: send }, beforeDrain })));

    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(reported).toHaveBeenCalledWith(expect.objectContaining({ description: "Couldn't take in the notes waiting to be sent" }));
  });

  it("does no housekeeping on a store that would not open", async () => {
    const onStoreOpened = jest.fn();
    const { result } = await renderHook(() => useOutboxEngine(options({ openStore: () => Promise.reject(new Error("no disk")), onStoreOpened })));

    await waitFor(() => expect(result.current.isStoreUnavailable).toBe(true));
    expect(onStoreOpened).not.toHaveBeenCalled();
  });

  it("marks the store unavailable when it won't open", async () => {
    const { result } = await renderHook(() => useOutboxEngine(options({ openStore: () => Promise.reject(new Error("no disk")) })));

    await waitFor(() => expect(result.current.isStoreUnavailable).toBe(true));
  });
});
