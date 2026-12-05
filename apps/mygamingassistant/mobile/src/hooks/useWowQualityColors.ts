import type { ItemQuality } from "@mygamingassistant/api-client/wow/data/itemSlots";
import { useTheme } from "@platform/mobile";
import { darkQualityColors, lightQualityColors } from "../constants/wowQualityColors";

/** The item quality colours of the theme in use. */
export function useWowQualityColors(): Readonly<Record<ItemQuality, string>> {
  return useTheme().isDark ? darkQualityColors : lightQualityColors;
}
