// The phone's SQLite is a native module Jest doesn't have, so a screen rendered through the real layout gets an
// in-memory outbox. outboxDb.test.ts runs the real module's SQL against Node's SQLite instead.
jest.mock("../../src/features/outbox/outboxDb", () => {
  const { memoryOutboxStore } = jest.requireActual("./memoryOutboxStore");
  return { openOutboxDb: () => Promise.resolve(memoryOutboxStore()) };
});
