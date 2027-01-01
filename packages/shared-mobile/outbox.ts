// @platform/mobile/outbox — the phone's SQLite store for the offline outbox.
//
// Kept out of the main entry because it needs expo-sqlite, which looks up its native module as soon as it's
// imported: in the main entry, every app would have to ship it or die at launch. It's an optional peer, so an app
// that imports this entry lists expo-sqlite in its own dependencies (test_conformance_mobile_deps.py checks both
// sides). The drainer and the row types it works with are in @platform/core; watchNetwork is in the main entry.

export { openOutboxStore } from "./src/outbox/openOutboxStore";

export type { OutboxStoreOptions } from "./src/types/OutboxStoreOptions";
