import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { NUDGE_ANDROID_CHANNEL, NUDGE_COPY } from "../../constants/nudge";

/** A reminder that goes off while the app is open still shows, as a banner. */
export function showNudgesInForeground(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true }),
  });
}

/** Sets the one local reminder for a visit and returns its id. It carries the visit's id only: no place, no position. */
export async function scheduleNudgeNotification(visitClientId: string, at: Date): Promise<string> {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(NUDGE_ANDROID_CHANNEL, { name: NUDGE_COPY.channelName, importance: Notifications.AndroidImportance.DEFAULT });
  }
  return Notifications.scheduleNotificationAsync({
    content: { title: NUDGE_COPY.notificationTitle, body: NUDGE_COPY.notificationBody, data: { visitClientId } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: NUDGE_ANDROID_CHANNEL },
  });
}

export async function cancelNudgeNotification(notificationId: string): Promise<void> {
  await Promise.allSettled([Notifications.cancelScheduledNotificationAsync(notificationId), Notifications.dismissNotificationAsync(notificationId)]);
}

/** The visit a tapped reminder is for, or null when the notification isn't one of ours. */
export function visitClientIdOf(response: Notifications.NotificationResponse | null | undefined): string | null {
  const id: unknown = response?.notification.request.content.data?.visitClientId;
  return typeof id === "string" && id !== "" ? id : null;
}
