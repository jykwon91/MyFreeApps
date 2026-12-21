import { Platform } from "react-native";

export const NUMBER_FIELD_MESSAGES = {
  outOfRange: (min: number, max: number) => `Enter a whole number from ${min} to ${max}.`,
  outOfRangeDecimals: (min: number, max: number, decimals: number) => `Enter a number from ${min} to ${max}, with up to ${decimals} decimal places.`,
  leaveOutComma: (typed: string) => `Leave out the comma (${typed.replaceAll(",", "")}).`,
} as const;

/** The system text scale from which the two boxes of a range stack: side by side, each label ("Required level from") would not fit its half. */
export const RANGE_FIELDS_STACK_FONT_SCALE = 1.3;

/** The keyboard for a number that may be negative: iOS's number pads have no minus sign, Android's signed pad does. */
export const NEGATIVE_NUMBER_KEYBOARD = Platform.select({ ios: "numbers-and-punctuation", default: "numeric" } as const);
