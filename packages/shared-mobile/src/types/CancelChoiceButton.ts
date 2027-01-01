import type { AlertButton } from "react-native";

/** The button that leaves things as they were: what Back and a tap outside the dialog choose. */
export type CancelChoiceButton = AlertButton & { style: "cancel" };
