// The App Group container is a native path Jest doesn't have, so screens rendered through the real layout get no
// drop box (as on Android, or an iOS build without the App Group). importSharedInbox.test.ts runs the importer over
// an in-memory one, and sharedInboxProvider.test.tsx hands the provider one.
jest.mock("../../src/features/outbox/sharedInbox", () => ({ openSharedInbox: () => null }));
