import type { ItemQuality } from "@mygamingassistant/api-client/wow/data/itemSlots";
import { darkColors, lightColors } from "@platform/mobile";

// Item names in the game's quality colours. __tests__/wowColors.test.ts holds each to 4.5:1 on every surface;
// the item's quality is also read out and written in its details.
export const lightQualityColors: Readonly<Record<ItemQuality, string>> = {
  poor: "#4b5563",
  common: lightColors.foreground,
  uncommon: "#166534",
  rare: "#1d4ed8",
  epic: "#7e22ce",
  legendary: "#9a3412",
  artifact: "#92400e",
  heirloom: "#0369a1",
};

export const darkQualityColors: Readonly<Record<ItemQuality, string>> = {
  poor: "#9ca3af",
  common: darkColors.foreground,
  uncommon: "#4ade80",
  rare: "#60a5fa",
  epic: "#c084fc",
  legendary: "#fb923c",
  artifact: "#fcd34d",
  heirloom: "#7dd3fc",
};
