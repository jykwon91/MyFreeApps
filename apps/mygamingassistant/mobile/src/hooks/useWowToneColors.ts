import type { ToneName } from "@mygamingassistant/api-client/wow/types/shared/toneName";
import { useTheme } from "@platform/mobile";
import { darkWowToneColors, lightWowToneColors } from "../constants/wowToneColors";

/** The tone colours of the theme in use. */
export function useWowToneColors(): Readonly<Record<ToneName, string>> {
  return useTheme().isDark ? darkWowToneColors : lightWowToneColors;
}
