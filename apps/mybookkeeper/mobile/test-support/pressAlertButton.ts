import { act } from "@testing-library/react-native";
import type { Alert } from "react-native";

type AlertSpy = jest.SpiedFunction<typeof Alert.alert>;

/** Taps a button of the most recent Alert, as the person would. Throws when it has no such button, so a wrong label can't pass silently. */
export async function pressAlertButton(alertSpy: AlertSpy, text: string): Promise<void> {
  const buttons = alertSpy.mock.calls.at(-1)?.[2] ?? [];
  const button = buttons.find((candidate) => candidate.text === text);
  if (!button) throw new Error(`The last alert has no "${text}" button; it has: ${buttons.map((candidate) => candidate.text).join(", ")}`);
  await act(async () => button.onPress?.());
}

/** Closes the most recent Alert without choosing a button, as Android's back button or a tap outside does. */
export async function dismissAlert(alertSpy: AlertSpy): Promise<void> {
  const onDismiss = alertSpy.mock.calls.at(-1)?.[3]?.onDismiss;
  if (!onDismiss) throw new Error("The last alert can't be dismissed");
  await act(async () => onDismiss());
}
