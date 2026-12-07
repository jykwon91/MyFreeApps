import type { ToneName } from "@mygamingassistant/api-client/wow/types/shared/toneName";
import { darkColors, lightColors } from "@platform/mobile";

// The shared code's tone names as text colours. A word or sign always says it too.
// __tests__/wowColors.test.ts holds each to 4.5:1 on every surface.
export const lightWowToneColors: Readonly<Record<ToneName, string>> = {
  danger: "#b91c1c",
  warning: "#9a3412",
  caution: "#854d0e",
  success: "#166534",
  muted: lightColors.mutedForeground,
};

export const darkWowToneColors: Readonly<Record<ToneName, string>> = {
  danger: "#f87171",
  warning: "#fb923c",
  caution: "#fde047",
  success: "#86efac",
  muted: darkColors.mutedForeground,
};
