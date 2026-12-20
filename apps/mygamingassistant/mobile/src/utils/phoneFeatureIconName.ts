import type { GameFeature } from "@mygamingassistant/api-client/types/gameFeature";
import { PHONE_WOW_ICON_NAMES } from "../constants/wowMenu";

/** The registry's picture for a page, or the phone's own where the registry's is already another page's here. */
export function phoneFeatureIconName(feature: GameFeature): GameFeature["iconName"] {
  return PHONE_WOW_ICON_NAMES[feature.path] ?? feature.iconName;
}
