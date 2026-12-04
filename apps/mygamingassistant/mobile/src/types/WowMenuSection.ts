import type { FeatureCategory } from "@mygamingassistant/api-client/types/featureCategory";
import type { GameFeature } from "@mygamingassistant/api-client/types/gameFeature";

/** One heading of the WoW menu and the pages under it. */
export interface WowMenuSection {
  category: FeatureCategory;
  features: GameFeature[];
}
