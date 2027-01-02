import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import { Alert, Platform } from "react-native";
import { NUDGE_GEOFENCE_TASK, NUDGE_STORE_KEYS } from "../src/constants/nudge";
import {
  changeNudgeEnabled,
  clearNudgeForSignOut,
  finishNudge,
  handleGeofenceExit,
  reconcileNudge,
  registerVisitNudge,
} from "../src/services/nudge/nudgeService";
import type { NudgeInput } from "../src/types/NudgeInput";
import { phone, resetFakePhone, scheduled, secureValues } from "./support/fakeNudgePhone";

jest.mock("expo-location", () => jest.requireActual("./support/nudgeNativeMocks").locationMock);
jest.mock("expo-secure-store", () => jest.requireActual("./support/nudgeNativeMocks").secureStoreMock);

const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute);
const MINUTE = 60_000;
// The restaurant's own position, as its record has it. Every number here must stay out of everything the phone keeps.
const RESTAURANT = { latitude: 41.2345678, longitude: -87.6543219 };

function visit(overrides: Partial<NudgeInput> = {}): NudgeInput {
  return { visitClientId: "visit-1", loggedAt: at(30, 12, 0), placeCoordinates: RESTAURANT, neverNudge: false, ...overrides };
}

/** The phone has already allowed everything, so no explanation is needed. */
function allowEverything(): void {
  Object.assign(phone, { notifications: true, foreground: true, always: true });
}

function record(): Record<string, unknown> | null {
  const raw = secureValues.get(NUDGE_STORE_KEYS.record);
  return raw === undefined ? null : (JSON.parse(raw) as Record<string, unknown>);
}

beforeEach(() => {
  resetFakePhone();
  jest.clearAllMocks();
  resetFakePhone();
});

describe("setting up the reminder for a visit just logged", () => {
  it("watches one 150 m circle round the restaurant, for leaving only, with the timed reminder as a backstop", async () => {
    allowEverything();

    expect(await registerVisitNudge(visit())).toBe("geofence");

    expect(Location.startGeofencingAsync).toHaveBeenCalledTimes(1);
    expect(Location.startGeofencingAsync).toHaveBeenCalledWith(NUDGE_GEOFENCE_TASK, [
      { identifier: "visit-1", latitude: RESTAURANT.latitude, longitude: RESTAURANT.longitude, radius: 150, notifyOnEnter: false, notifyOnExit: true },
    ]);
    expect(scheduled).toHaveLength(1);
    expect(scheduled[0].at).toEqual(at(30, 13, 30));
    expect(record()).toMatchObject({ visitClientId: "visit-1", mode: "geofence", notificationId: scheduled[0].id });
  });

  it("schedules one reminder, not two, when two saves race each other", async () => {
    Object.assign(phone, { notifications: true });

    await Promise.all([registerVisitNudge(visit({ placeCoordinates: null })), registerVisitNudge(visit({ placeCoordinates: null }))]);

    expect(scheduled).toHaveLength(1);
  });

  it("leaves one reminder for the later of two saves for different visits", async () => {
    Object.assign(phone, { notifications: true });

    await Promise.all([
      registerVisitNudge(visit({ placeCoordinates: null })),
      registerVisitNudge(visit({ visitClientId: "visit-2", placeCoordinates: null, loggedAt: at(30, 12, 5) })),
    ]);

    expect(scheduled).toHaveLength(1);
    expect(scheduled[0].content.data).toEqual({ visitClientId: "visit-2" });
  });

  it("keeps at most one geofence: a new visit takes down the last one's before it starts its own", async () => {
    allowEverything();
    await registerVisitNudge(visit());
    jest.mocked(Location.stopGeofencingAsync).mockClear();

    await registerVisitNudge(visit({ visitClientId: "visit-2", loggedAt: at(30, 13, 0) }));

    expect(Location.stopGeofencingAsync).toHaveBeenCalledTimes(1);
    expect(jest.mocked(Location.stopGeofencingAsync).mock.invocationCallOrder[0]).toBeLessThan(jest.mocked(Location.startGeofencingAsync).mock.invocationCallOrder[1]);
    expect(phone.geofenceRunning).toBe(true);
    expect(record()).toMatchObject({ visitClientId: "visit-2" });
  });

  it("cancels the last visit's scheduled reminder when a new visit replaces it", async () => {
    Object.assign(phone, { notifications: true });
    await registerVisitNudge(visit({ placeCoordinates: null }));
    expect(scheduled).toHaveLength(1);

    await registerVisitNudge(visit({ visitClientId: "visit-2", placeCoordinates: null, loggedAt: at(30, 14, 0) }));

    expect(scheduled).toHaveLength(1);
    expect(scheduled[0].content.data).toEqual({ visitClientId: "visit-2" });
  });

  it("is once per visit: setting it up again for the same visit changes nothing", async () => {
    allowEverything();
    await registerVisitNudge(visit());
    jest.mocked(Location.startGeofencingAsync).mockClear();

    expect(await registerVisitNudge(visit())).toBe("already-set");

    expect(Location.startGeofencingAsync).not.toHaveBeenCalled();
  });

  it("falls back to a timed reminder 90 minutes after logging when Always isn't allowed", async () => {
    Object.assign(phone, { notifications: true, foreground: true, always: false, grantsAlways: false });
    phone.rationaleAnswer = "Continue";

    expect(await registerVisitNudge(visit())).toBe("timed");

    expect(Location.startGeofencingAsync).not.toHaveBeenCalled();
    expect(scheduled).toHaveLength(1);
    expect(scheduled[0].at).toEqual(at(30, 13, 30));
    expect(record()).toMatchObject({ mode: "timed", notificationId: scheduled[0].id });
  });

  it("falls back to a timed reminder, with no location asked for, for a place with no position", async () => {
    Object.assign(phone, { notifications: true });

    expect(await registerVisitNudge(visit({ placeCoordinates: null }))).toBe("timed");

    expect(Location.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
    expect(Location.startGeofencingAsync).not.toHaveBeenCalled();
    expect(scheduled[0].at).toEqual(at(30, 13, 30));
  });

  it("falls back to a timed reminder when the phone refuses to start the geofence", async () => {
    allowEverything();
    jest.mocked(Location.startGeofencingAsync).mockRejectedValueOnce(new Error("too many regions"));

    expect(await registerVisitNudge(visit())).toBe("timed");

    expect(scheduled).toHaveLength(1);
  });

  it("holds a timed reminder due in quiet hours until 8 the next morning", async () => {
    Object.assign(phone, { notifications: true });

    await registerVisitNudge(visit({ placeCoordinates: null, loggedAt: at(30, 21, 0) }));

    expect(scheduled[0].at).toEqual(at(31, 8));
  });

  it("on Android, which has no background location, never asks for location and times the reminder", async () => {
    Object.assign(phone, { notifications: true });
    const platform = jest.replaceProperty(Platform, "OS", "android");
    try {
      expect(await registerVisitNudge(visit())).toBe("timed");
    } finally {
      platform.restore();
    }

    expect(Location.getBackgroundPermissionsAsync).not.toHaveBeenCalled();
    expect(Location.startGeofencingAsync).not.toHaveBeenCalled();
    expect(Notifications.setNotificationChannelAsync).toHaveBeenCalled();
  });

  it("does nothing for a place marked never to remind about", async () => {
    allowEverything();

    expect(await registerVisitNudge(visit({ neverNudge: true }))).toBe("never-for-place");

    expect(Location.startGeofencingAsync).not.toHaveBeenCalled();
    expect(scheduled).toHaveLength(0);
    expect(record()).toBeNull();
  });

  it("does nothing while reminders are turned off", async () => {
    allowEverything();
    await changeNudgeEnabled(false);

    expect(await registerVisitNudge(visit())).toBe("off");

    expect(Location.startGeofencingAsync).not.toHaveBeenCalled();
    expect(scheduled).toHaveLength(0);
  });

  it("does nothing, quietly, when notifications are refused", async () => {
    Object.assign(phone, { grantsNotifications: false });

    expect(await registerVisitNudge(visit())).toBe("no-notifications");

    expect(Location.startGeofencingAsync).not.toHaveBeenCalled();
    expect(scheduled).toHaveLength(0);
  });
});

describe("asking for what reminders need", () => {
  it("explains first, then asks for notifications and Always, in that order, once the first visit is confirmed", async () => {
    await registerVisitNudge(visit());

    expect(Alert.alert).toHaveBeenCalledTimes(1);
    expect(jest.mocked(Alert.alert).mock.invocationCallOrder[0]).toBeLessThan(jest.mocked(Notifications.requestPermissionsAsync).mock.invocationCallOrder[0]);
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(Location.requestBackgroundPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(jest.mocked(Notifications.requestPermissionsAsync).mock.invocationCallOrder[0]).toBeLessThan(jest.mocked(Location.requestBackgroundPermissionsAsync).mock.invocationCallOrder[0]);
    expect(phone.geofenceRunning).toBe(true);
  });

  it("asks for nothing when the owner says Not now, and doesn't ask again on the next visit", async () => {
    phone.rationaleAnswer = "Not now";

    expect(await registerVisitNudge(visit())).toBe("no-notifications");
    await registerVisitNudge(visit({ visitClientId: "visit-2" }));

    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(Location.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
    expect(Alert.alert).toHaveBeenCalledTimes(1);
  });

  it("falls back to a timed reminder without asking Always again when Always was refused once", async () => {
    phone.grantsAlways = false;
    await registerVisitNudge(visit());
    jest.mocked(Location.requestBackgroundPermissionsAsync).mockClear();

    expect(await registerVisitNudge(visit({ visitClientId: "visit-2" }))).toBe("timed");

    expect(Location.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it("asks again, once, after reminders are turned off and on", async () => {
    phone.rationaleAnswer = "Not now";
    await registerVisitNudge(visit());
    await changeNudgeEnabled(false);
    await changeNudgeEnabled(true);
    phone.rationaleAnswer = "Continue";

    expect(await registerVisitNudge(visit({ visitClientId: "visit-2" }))).toBe("geofence");
  });
});

describe("the one-time Always question", () => {
  it("isn't spent on a first visit typed in by hand: it is asked at the first visit with a saved position", async () => {
    await registerVisitNudge(visit({ placeCoordinates: null }));
    expect(Location.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
    expect(phone.notifications).toBe(true);

    expect(await registerVisitNudge(visit({ visitClientId: "visit-2", loggedAt: at(30, 14, 0) }))).toBe("geofence");

    expect(Location.requestBackgroundPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(Alert.alert).toHaveBeenCalledTimes(2);
  });

  it("doesn't explain notifications again on a second visit typed in by hand when they were refused", async () => {
    Object.assign(phone, { grantsNotifications: false });
    await registerVisitNudge(visit({ placeCoordinates: null }));

    await registerVisitNudge(visit({ visitClientId: "visit-2", placeCoordinates: null, loggedAt: at(30, 14, 0) }));

    expect(Alert.alert).toHaveBeenCalledTimes(1);
  });
});

describe("the owner leaving the restaurant", () => {
  async function watching(): Promise<void> {
    allowEverything();
    await registerVisitNudge(visit());
  }

  it("schedules one reminder 45 minutes after logging when they leave early, and takes the geofence down", async () => {
    await watching();

    await handleGeofenceExit("visit-1", at(30, 12, 20));

    expect(scheduled).toHaveLength(1);
    expect(scheduled[0].at).toEqual(at(30, 12, 45));
    expect(phone.geofenceRunning).toBe(false);
    expect(record()).toMatchObject({ mode: "scheduled", notificationId: scheduled[0].id });
  });

  it("replaces the 90-minute backstop with the reminder timed from leaving, not adding a second", async () => {
    await watching();
    const backstop = scheduled[0].id;

    await handleGeofenceExit("visit-1", at(30, 12, 20));

    expect(scheduled.map((item) => item.id)).not.toContain(backstop);
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(backstop);
    expect(scheduled).toHaveLength(1);
  });

  it("leaves the backstop as the visit's one reminder when it has already gone off by the time they leave", async () => {
    await watching();
    const backstop = scheduled[0].id;

    await handleGeofenceExit("visit-1", at(30, 15, 0));

    expect(scheduled.map((item) => item.id)).toEqual([backstop]);
    expect(phone.geofenceRunning).toBe(false);
    expect(record()).toMatchObject({ mode: "scheduled", notificationId: backstop });
  });

  it("schedules it 10 minutes after they leave when they stayed longer", async () => {
    await watching();

    await handleGeofenceExit("visit-1", at(30, 13, 0));

    expect(scheduled[0].at).toEqual(new Date(at(30, 13, 0).getTime() + 10 * MINUTE));
  });

  it("defers a reminder that falls in quiet hours to 8 the next morning", async () => {
    await watching();

    await registerVisitNudge(visit({ visitClientId: "visit-late", loggedAt: at(30, 21, 0) }));
    await handleGeofenceExit("visit-late", at(30, 21, 55));

    expect(scheduled[0].at).toEqual(at(31, 8));
  });

  it("is once per visit: a second exit for it schedules nothing more", async () => {
    await watching();
    await handleGeofenceExit("visit-1", at(30, 14, 0));

    await handleGeofenceExit("visit-1", at(30, 15, 0));

    expect(scheduled).toHaveLength(1);
  });

  it("ignores an exit from a region that isn't the current visit's, and still takes it down", async () => {
    await watching();

    await handleGeofenceExit("an-older-visit", at(30, 14, 0));

    expect(scheduled).toHaveLength(1);
    expect(scheduled[0].at).toEqual(at(30, 13, 30));
    expect(phone.geofenceRunning).toBe(false);
  });

  it("schedules nothing for an exit after the geofence's time is up", async () => {
    await watching();

    await handleGeofenceExit("visit-1", at(31, 1, 0));

    expect(scheduled).toHaveLength(0);
    expect(record()).toBeNull();
  });
});

describe("taking a reminder down", () => {
  it("removes the geofence and the notification when the visit is finished", async () => {
    allowEverything();
    await registerVisitNudge(visit());
    await handleGeofenceExit("visit-1", at(30, 14, 0));

    await finishNudge("visit-1");

    expect(scheduled).toHaveLength(0);
    expect(phone.geofenceRunning).toBe(false);
    expect(record()).toBeNull();
  });

  it("leaves another visit's reminder alone when a different visit is finished", async () => {
    allowEverything();
    await registerVisitNudge(visit());

    await finishNudge("some-other-visit");

    expect(phone.geofenceRunning).toBe(true);
    expect(record()).not.toBeNull();
  });

  it("removes a geofence nobody left once its time is up, when the app next opens", async () => {
    allowEverything();
    await registerVisitNudge(visit());

    await reconcileNudge(at(30, 20, 0));
    expect(phone.geofenceRunning).toBe(true);

    await reconcileNudge(at(31, 0, 1));
    expect(phone.geofenceRunning).toBe(false);
    expect(record()).toBeNull();
  });

  it("removes a timed reminder that went off a day ago", async () => {
    Object.assign(phone, { notifications: true });
    await registerVisitNudge(visit({ placeCoordinates: null }));

    await reconcileNudge(at(31, 14, 0));

    expect(scheduled).toHaveLength(0);
    expect(record()).toBeNull();
  });

  it("turning reminders off removes the one waiting", async () => {
    allowEverything();
    await registerVisitNudge(visit());

    await changeNudgeEnabled(false);

    expect(phone.geofenceRunning).toBe(false);
    expect(record()).toBeNull();
  });

  it("signing out removes the one waiting", async () => {
    allowEverything();
    await registerVisitNudge(visit());

    await clearNudgeForSignOut();

    expect(phone.geofenceRunning).toBe(false);
    expect(record()).toBeNull();
  });

  it("treats a damaged record as none", async () => {
    secureValues.set(NUDGE_STORE_KEYS.record, "{not json");
    allowEverything();

    expect(await registerVisitNudge(visit())).toBe("geofence");
  });
});

describe("what the phone keeps", () => {
  it("keeps no position, no place name and no coordinates, in the record or in the reminder", async () => {
    allowEverything();
    await registerVisitNudge(visit());
    await handleGeofenceExit("visit-1", at(30, 14, 0));

    const everythingKept = JSON.stringify([...secureValues.entries(), scheduled]);
    expect(everythingKept).not.toMatch(/41\.23|87\.65|latitude|longitude|lat\b|lng\b/);
    expect(Object.keys(record() ?? {}).sort()).toEqual(["expiresAt", "loggedAt", "mode", "notificationId", "visitClientId"]);
  });

  it("words the reminder without the restaurant's name", async () => {
    Object.assign(phone, { notifications: true });
    await registerVisitNudge(visit({ placeCoordinates: null }));

    expect(scheduled[0].content).toEqual({ title: "Finish your visit?", body: "Add what you had while you still remember it.", data: { visitClientId: "visit-1" } });
  });
});
