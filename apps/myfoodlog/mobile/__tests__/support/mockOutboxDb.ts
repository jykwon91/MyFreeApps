// The phone's SQLite is a native module Jest doesn't have, so a screen rendered through the real layout gets an
// in-memory outbox. packages/shared-mobile's outbox tests run the real store's SQL against Node's SQLite instead.
jest.mock("../../src/features/outbox/outboxDb", () => {
  const { memoryOutboxStore } = jest.requireActual("@platform/core/__tests__/support/memoryOutboxStore");
  return { openOutboxDb: () => Promise.resolve(memoryOutboxStore()) };
});
