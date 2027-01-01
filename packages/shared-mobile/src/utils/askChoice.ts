import { Alert } from "react-native";
import type { ChoiceButtons } from "../types/ChoiceButtons";

/**
 * Asks a question in the phone's dialog. Every dialog in a phone app goes through here: Android's Back
 * key and a tap outside the dialog dismiss it only when it is `cancelable`, and a dismissal counts as the
 * first button (the one that keeps things as they were), never as a confirmation. iOS has no dismissal.
 */
export function askChoice(title: string, message: string | undefined, buttons: ChoiceButtons): void {
  const [cancel] = buttons;
  Alert.alert(title, message, [...buttons], { cancelable: true, onDismiss: () => cancel.onPress?.() });
}
