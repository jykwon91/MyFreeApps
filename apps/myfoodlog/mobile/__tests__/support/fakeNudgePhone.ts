import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { Alert, type AlertButton } from "react-native";

/** The phone's secure store, held in memory. */
export const secureValues = new Map<string, string>();

export interface PhoneState {
  notifications: boolean;
  foreground: boolean;
  always: boolean;
  /** What the phone answers when the app asks (a refused one stays refused). */
  grantsNotifications: boolean;
  grantsForeground: boolean;
  grantsAlways: boolean;
  geofenceRunning: boolean;
  /** The button the owner taps at the app's own explanation. */
  rationaleAnswer: "Continue" | "Not now";
}

export const phone: PhoneState = {
  notifications: false,
  foreground: false,
  always: false,
  grantsNotifications: true,
  grantsForeground: true,
  grantsAlways: true,
  geofenceRunning: false,
  rationaleAnswer: "Continue",
};

export const scheduled: { id: string; at: Date; content: Record<string, unknown> }[] = [];
let nextId = 1;

/** Wires every native module the reminders use to a phone the test can set up and look at. Call in `beforeEach`. */
export function resetFakePhone(): void {
  secureValues.clear();
  scheduled.length = 0;
  nextId = 1;
  Object.assign(phone, { notifications: false, foreground: false, always: false, grantsNotifications: true, grantsForeground: true, grantsAlways: true, geofenceRunning: false, rationaleAnswer: "Continue" });

  jest.mocked(SecureStore.getItemAsync).mockImplementation(async (key) => secureValues.get(key) ?? null);
  jest.mocked(SecureStore.setItemAsync).mockImplementation(async (key, value) => void secureValues.set(key, value));
  jest.mocked(SecureStore.deleteItemAsync).mockImplementation(async (key) => void secureValues.delete(key));

  jest.mocked(Notifications.getPermissionsAsync).mockImplementation(async () => ({ granted: phone.notifications }) as never);
  jest.mocked(Notifications.requestPermissionsAsync).mockImplementation(async () => {
    phone.notifications = phone.grantsNotifications;
    return { granted: phone.notifications } as never;
  });
  jest.mocked(Notifications.scheduleNotificationAsync).mockImplementation(async ({ content, trigger }) => {
    const id = `n${nextId++}`;
    scheduled.push({ id, at: (trigger as { date: Date }).date, content: content as Record<string, unknown> });
    return id;
  });
  jest.mocked(Notifications.cancelScheduledNotificationAsync).mockImplementation(async (id) => {
    const index = scheduled.findIndex((item) => item.id === id);
    if (index >= 0) scheduled.splice(index, 1);
  });
  jest.mocked(Notifications.dismissNotificationAsync).mockResolvedValue(undefined);
  jest.mocked(Notifications.setNotificationChannelAsync).mockResolvedValue(null);

  jest.mocked(Location.getForegroundPermissionsAsync).mockImplementation(async () => ({ granted: phone.foreground, canAskAgain: true }) as never);
  jest.mocked(Location.requestForegroundPermissionsAsync).mockImplementation(async () => {
    phone.foreground = phone.grantsForeground;
    return { granted: phone.foreground } as never;
  });
  jest.mocked(Location.getBackgroundPermissionsAsync).mockImplementation(async () => ({ granted: phone.always }) as never);
  jest.mocked(Location.requestBackgroundPermissionsAsync).mockImplementation(async () => {
    phone.always = phone.grantsAlways;
    return { granted: phone.always } as never;
  });
  jest.mocked(Location.startGeofencingAsync).mockImplementation(async () => void (phone.geofenceRunning = true));
  jest.mocked(Location.stopGeofencingAsync).mockImplementation(async () => void (phone.geofenceRunning = false));
  jest.mocked(Location.hasStartedGeofencingAsync).mockImplementation(async () => phone.geofenceRunning);

  jest.spyOn(Alert, "alert").mockImplementation((_title, _message, buttons) => {
    (buttons as AlertButton[]).find((button) => button.text === phone.rationaleAnswer)?.onPress?.();
  });
}
