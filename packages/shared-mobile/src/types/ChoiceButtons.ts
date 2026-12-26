import type { AlertButton } from "react-native";
import type { CancelChoiceButton } from "./CancelChoiceButton";

/** The buttons of a question, the safe one first; TypeScript refuses a question with no safe answer. */
export type ChoiceButtons = readonly [CancelChoiceButton, ...AlertButton[]];
