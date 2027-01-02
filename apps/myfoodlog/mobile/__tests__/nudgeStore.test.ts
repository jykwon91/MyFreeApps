import * as SecureStore from "expo-secure-store";
import {
  clearNudgeRecord,
  forgetAskedAboutNudges,
  hasAskedAboutNudges,
  isNudgeEnabled,
  markAskedAboutNudges,
  readNudgeRecord,
  setNudgeEnabled,
  writeNudgeRecord,
} from "../src/lib/nudgeStore";
import { resetFakePhone } from "./support/fakeNudgePhone";

jest.mock("expo-location", () => jest.requireActual("./support/nudgeNativeMocks").locationMock);
jest.mock("expo-secure-store", () => jest.requireActual("./support/nudgeNativeMocks").secureStoreMock);

const AFTER_FIRST_UNLOCK = { keychainAccessible: "AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY" };
const RECORD = { visitClientId: "v1", loggedAt: "2026-12-30T12:00:00.000Z", mode: "timed", notificationId: "n1", expiresAt: "2026-12-31T12:00:00.000Z" } as const;

beforeEach(() => {
  jest.clearAllMocks();
  resetFakePhone();
});

describe("the reminder's secure store", () => {
  it("is readable after the first unlock on every read, write and delete, so the background task can use it with the phone locked", async () => {
    await writeNudgeRecord(RECORD);
    await readNudgeRecord();
    await clearNudgeRecord();
    await setNudgeEnabled(false);
    await isNudgeEnabled();
    await markAskedAboutNudges(true);
    await markAskedAboutNudges(false);
    await hasAskedAboutNudges(true);
    await hasAskedAboutNudges(false);
    await forgetAskedAboutNudges();

    const calls = [
      ...jest.mocked(SecureStore.getItemAsync).mock.calls.map((call) => call[1]),
      ...jest.mocked(SecureStore.setItemAsync).mock.calls.map((call) => call[2]),
      ...jest.mocked(SecureStore.deleteItemAsync).mock.calls.map((call) => call[1]),
    ];
    expect(calls.length).toBeGreaterThan(10);
    expect(calls.every((options) => JSON.stringify(options) === JSON.stringify(AFTER_FIRST_UNLOCK))).toBe(true);
  });
});
