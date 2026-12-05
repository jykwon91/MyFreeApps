import type { FeatureCategory } from "./featureCategory";
import type { FeatureCategoryId } from "./featureCategoryId";
import type { GameFeature } from "./gameFeature";

export interface CompanionGameEntry {
  slug: string;
  /** The game's display name, as the backend's games list has it: for showing the game before that list loads. */
  name: string;
  landingPath: `/${string}`;
  tagline: string;
  /** The feature groups, in display order. Every feature names one of these. */
  categories: readonly FeatureCategory[];
  /** The group the game's Overview link leads in the menu. */
  overviewCategory: FeatureCategoryId;
  /** In display order within each category. */
  features: readonly GameFeature[];
}
