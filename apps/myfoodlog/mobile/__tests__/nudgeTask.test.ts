import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { NUDGE_GEOFENCE_TASK } from "../src/constants/nudge";
import "../src/services/nudge/nudgeTask";
import { registerVisitNudge } from "../src/services/nudge/nudgeService";
import { phone, resetFakePhone, scheduled } from "./support/fakeNudgePhone";

jest.mock("expo-location", () => jest.requireActual("./support/nudgeNativeMocks").locationMock);
jest.mock("expo-secure-store", () => jest.requireActual("./support/nudgeNativeMocks").secureStoreMock);
jest.mock("expo-task-manager", () => ({ defineTask: jest.fn() }));

type TaskBody = (event: { data?: unknown; error?: unknown }) => Promise<void>;

// Defined when the app's JavaScript loads, which the entry file's import of this file does.
const [taskName, taskBody] = jest.mocked(TaskManager.defineTask).mock.calls[0] as unknown as [string, TaskBody];

beforeEach(async () => {
  resetFakePhone();
  Object.assign(phone, { notifications: true, foreground: true, always: true });
  await registerVisitNudge({ visitClientId: "visit-1", loggedAt: new Date(Date.now() - 50 * 60_000), placeCoordinates: { latitude: 1, longitude: 2 }, neverNudge: false });
});

describe("the geofence task", () => {
  it("is the task the geofence is started for", () => {
    expect(taskName).toBe(NUDGE_GEOFENCE_TASK);
  });

  it("schedules the reminder when the phone reports an exit from the visit's region", async () => {
    await taskBody({ data: { eventType: Location.GeofencingEventType.Exit, region: { identifier: "visit-1", latitude: 1, longitude: 2, radius: 150 } } });

    // The timed backstop set when the visit was logged is replaced by one timed from leaving.
    expect(scheduled.map((item) => item.id)).toEqual(["n2"]);
    expect(phone.geofenceRunning).toBe(false);
  });

  it.each([
    ["an entry", { data: { eventType: Location.GeofencingEventType.Enter, region: { identifier: "visit-1" } } }],
    ["an error", { error: new Error("denied") }],
    ["no data", {}],
    ["a region with no id", { data: { eventType: Location.GeofencingEventType.Exit, region: {} } }],
  ])("does nothing for %s", async (_name, event) => {
    await taskBody(event);

    expect(scheduled.map((item) => item.id)).toEqual(["n1"]);
    expect(phone.geofenceRunning).toBe(true);
  });
});
