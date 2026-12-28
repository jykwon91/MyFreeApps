import * as Haptics from "expo-haptics";

// Haptics are a nicety: a phone without them (or with them off) just stays still.
function ignore(): void {}

/** A save that worked. */
export function successHaptic(): void {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(ignore);
}

/** A save that didn't. */
export function errorHaptic(): void {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(ignore);
}

/** A choice picked, such as a list to move a note to. */
export function selectionHaptic(): void {
  Haptics.selectionAsync().catch(ignore);
}

/** A light tap, such as ticking a checklist item. */
export function lightHaptic(): void {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(ignore);
}
