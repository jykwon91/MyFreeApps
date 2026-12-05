import type { StandingToneName } from "@mygamingassistant/api-client/wow/types/character/standingToneName";

/** The website's colours for a reputation standing's label, by what it says. */
export const STANDING_TEXT_CLASSES: Readonly<Record<StandingToneName, string>> = {
  danger: "bg-red-500/15 text-red-700 dark:text-red-300",
  warning: "bg-orange-500/15 text-orange-700 dark:text-orange-300",
  caution: "bg-yellow-500/15 text-yellow-800 dark:text-yellow-300",
  success: "bg-green-500/15 text-green-700 dark:text-green-300",
};

/** The bar's fill, matching the label's colour. */
export const STANDING_BAR_CLASSES: Readonly<Record<StandingToneName, string>> = {
  danger: "bg-red-500",
  warning: "bg-orange-500",
  caution: "bg-yellow-500",
  success: "bg-green-600",
};
